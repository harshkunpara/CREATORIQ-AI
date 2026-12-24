"""
Natural Language Understanding (NLU) Service for Campaign Command Center & Revision Copilot.
Uses google-genai (>=3.8.0) Interactions API with strict Pydantic JSON schema when GEMINI_API_KEY
is available, and falls back transparently to a deterministic NLP parser when unconfigured.
Never fabricates numerical performance predictions.
"""

from __future__ import annotations

import re
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

from backend.app.config import RUNTIME_OVERRIDES, get_server_gemini_api_key, sanitize_api_key
from backend.app.schemas import CampaignPlan, ExtractedCampaignConstraints, ObjectiveType


CANONICAL_NICHES = [
    "Skincare & Beauty",
    "College & Youth Lifestyle",
    "Tech & Gadgets",
    "Fitness & Wellness",
    "Food & Culinary",
    "Education & Career",
    "Finance & Business",
    "Fashion & Style",
    "Gaming & Esports",
    "Travel & Vlogs",
    "Comedy & Sketches",
    "Music & Pop Culture",
    "Entertainment & Cinema",
]

NICHE_SYNONYMS: dict[str, list[str]] = {
    "Skincare & Beauty": ["sunscreen", "spf", "skincare", "skin care", "skin", "beauty", "cosmetic", "makeup", "serum", "moisturizer", "acne", "glow", "dermat", "haircare", "grooming", "lotion", "lip", "cleanser"],
    "College & Youth Lifestyle": ["college", "campus", "university", "student", "students", "youth", "gen z", "gen-z", "hostel", "dorm", "freshers", "teen", "young adult", "18-25", "18–25", "lifestyle", "routine"],
    "Tech & Gadgets": ["tech", "smartphone", "phone", "laptop", "gadget", "app", "software", "ai", "electronics", "headphone", "earbuds", "gaming laptop", "camera", "saas", "coding"],
    "Fitness & Wellness": ["fitness", "gym", "workout", "protein", "supplement", "yoga", "wellness", "health", "sports", "running", "athleisure", "nutrition", "active", "outdoor", "sweat"],
    "Food & Culinary": ["food", "drink", "beverage", "snack", "coffee", "tea", "chai", "chocolate", "nutrition bar", "restaurant", "recipe", "cooking", "kitchen"],
    "Education & Career": ["education", "edtech", "course", "exam", "upskill", "learning", "coding bootcamp", "career", "internship", "study", "books", "tutorial"],
    "Finance & Business": ["finance", "fintech", "upi", "bank", "credit", "investing", "mutual fund", "insurance", "startup", "b2b", "business", "money"],
    "Fashion & Style": ["fashion", "apparel", "clothing", "wear", "sneaker", "shoes", "watch", "jewellery", "streetwear", "style", "outfit", "summer wear"],
    "Gaming & Esports": ["game", "gaming", "esports", "mobile game", "bgmi", "valorant", "console", "streamer"],
    "Travel & Vlogs": ["travel", "trip", "backpack", "hotel", "luggage", "resort", "vacation", "tourism", "vlog", "summer trip"],
    "Comedy & Sketches": ["comedy", "humor", "humour", "meme", "sketch", "relatable", "entertainment", "standup"],
    "Music & Pop Culture": ["music", "festival", "concert", "audio", "song", "pop", "creator music"],
    "Entertainment & Cinema": ["movie", "ott", "series", "cinema", "bollywood", "show", "trailer", "celebrity"],
}


class GeminiNLUSchema(BaseModel):
    campaign_title: str = Field(description="Concise 3-7 word campaign title.")
    product_category: str = Field(description="Product or brand category being promoted.")
    target_audience: str = Field(description="Audience segment summary.")
    age_group: str = Field(description="Target age band, e.g. 18-25.")
    region_focus: str = Field(description="Primary target geography, e.g. India.")
    budget_inr: int = Field(description="Marketing budget in INR. Use 1000000 if unstated.")
    budget_explicitly_provided: bool = Field(description="True only if user mentioned a budget number.")
    objective_type: ObjectiveType = Field(description="Primary optimization goal: engagement, reach, or balanced.")
    relevant_niches: list[str] = Field(description="1-4 matching canonical niches from the allowed list.")
    extracted_keywords: list[str] = Field(description="5-12 high-signal campaign keywords.")
    desired_creator_tiers: list[str] = Field(description="Recommended tiers such as Nano, Micro, Mid, Macro.")
    clarification_needed: bool = Field(description="True only if essential info is missing and materially alters creator selection.")
    clarification_questions: list[str] = Field(description="Up to 2 targeted clarification questions if clarification_needed is true.")


class GeminiNLRevisionSchema(BaseModel):
    action_type: Literal["recalculate", "explain", "clarification_needed"] = Field(
        description="Whether to recalculate the MILP portfolio, explain a creator/decision strictly from verified plan facts, or ask clarification when ambiguous."
    )
    interpretation_summary: str = Field(description="1 concise sentence summarizing what manager changes were requested.")
    new_budget_inr: Optional[int] = Field(default=None, description="Explicit new budget in INR if requested directly.")
    budget_delta_pct: Optional[float] = Field(default=None, description="Percentage adjustment to current budget (e.g. -20 for 'reduced by 20%', +25 for 'increased by 25%').")
    objective_type: Optional[ObjectiveType] = Field(default=None, description="New objective if requested.")
    exclude_creator_ids: list[str] = Field(default_factory=list, description="Valid CR-... IDs to exclude or replace.")
    pin_creator_ids: list[str] = Field(default_factory=list, description="Valid CR-... IDs to explicitly pin/include (e.g. named replacement).")
    priority_niches: list[str] = Field(default_factory=list, description="Canonical niches from allowed list to prioritize more strongly.")
    risk_tolerance: Optional[Literal["strict", "moderate", "permissive"]] = Field(default=None, description="Risk posture update if requested.")
    max_creator_share_pct: Optional[float] = Field(default=None, description="Updated anti-concentration share cap percent if requested.")
    explain_creator_id: Optional[str] = Field(default=None, description="Valid CR-... ID if manager asked why a specific creator was selected/rejected.")
    clarification_needed: bool = Field(default=False)
    clarification_questions: list[str] = Field(default_factory=list)


def parse_budget_inr(text: str) -> tuple[int, bool]:
    # Match crore (e.g. 1cr, 1.5crore)
    m_cr = re.search(r"(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:cr|crore)\b", text.lower().replace(",", ""))
    if m_cr:
        return max(25_000, int(float(m_cr.group(1)) * 10_000_000)), True

    # Match lakh / lacs (e.g. 10 lakh, 6L, 10 lacs)
    m_lakh = re.search(r"(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac|lacs|l)\b", text.lower().replace(",", ""))
    if m_lakh:
        return max(25_000, int(float(m_lakh.group(1)) * 100_000)), True

    # Match explicit ₹ / Rs / INR numeric amount (handles Indian commas like 10,00,000)
    m_inr = re.search(r"(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)", text.lower())
    if m_inr:
        raw_num = m_inr.group(1).replace(",", "")
        try:
            val = int(float(raw_num))
            if val >= 5_000:
                return val, True
        except ValueError:
            pass

    # Match standalone 6-8 digit number near budget/to/at/of (e.g. "reduce to 600000")
    m_budget_num = re.search(r"(?:budget|to|at|of)[^\d]{0,18}([\d,]{5,12})\b", text.lower())
    if m_budget_num:
        try:
            val = int(m_budget_num.group(1).replace(",", ""))
            if val >= 5_000:
                return val, True
        except ValueError:
            pass

    # Match USD ($) fallback if specified
    m_usd = re.search(r"\$\s*([\d,]+(?:\.\d+)?)\s*(k)?", text.lower())
    if m_usd:
        val = float(m_usd.group(1).replace(",", ""))
        if m_usd.group(2) == "k":
            val *= 1000.0
        return max(25_000, int(val * 85.0)), True

    return 1_000_000, False


def deterministic_parse_campaign(prompt: str, budget_override: Optional[int] = None, mode_label: str = "deterministic_fallback") -> ExtractedCampaignConstraints:
    text_low = prompt.lower()
    budget_inr, budget_found = parse_budget_inr(prompt)
    if budget_override is not None:
        budget_inr = budget_override
        budget_found = True

    if any(w in text_low for w in ["reach", "awareness", "impressions", "eyeballs", "views", "launch awareness"]):
        if any(w in text_low for w in ["engagement", "authentic", "comments", "community", "interaction"]):
            objective: ObjectiveType = "balanced"
        else:
            objective = "reach"
    elif any(w in text_low for w in ["engagement", "authentic", "interaction", "comments", "likes", "community", "conversion"]):
        objective = "engagement"
    else:
        objective = "balanced"

    age_m = re.search(r"\b(\d{2}\s*[-–to]+\s*\d{2})\b", prompt)
    age_group = age_m.group(1).replace("–", "-").replace(" ", "") if age_m else ("18-25" if any(w in text_low for w in ["college", "student", "youth", "gen z"]) else "18-34")

    if any(w in text_low for w in ["us ", "usa", "united states", "american"]):
        region_focus = "Global / US + India"
    elif any(w in text_low for w in ["uk", "london", "britain", "europe"]):
        region_focus = "Global / UK + India"
    else:
        region_focus = "India (Primary)"

    niche_scores: list[tuple[str, int, list[str]]] = []
    for niche, terms in NICHE_SYNONYMS.items():
        hits = [t for t in terms if re.search(r"\b" + re.escape(t) + r"\b", text_low)]
        if hits:
            niche_scores.append((niche, len(hits), hits))
    niche_scores.sort(key=lambda x: x[1], reverse=True)

    relevant_niches = [n[0] for n in niche_scores[:4]]
    extracted_kws: list[str] = []
    for _, _, hits in niche_scores[:4]:
        for h in hits:
            if h not in extracted_kws:
                extracted_kws.append(h)

    extra_tokens = re.findall(r"[a-zA-Z]{4,}", text_low)
    stop = {"with", "have", "want", "that", "this", "from", "your", "their", "brand", "launching", "marketing", "budget", "target", "audience", "years", "maximum", "authentic", "engagement", "campaign", "creators"}
    for tok in extra_tokens:
        if tok not in stop and tok not in extracted_kws:
            extracted_kws.append(tok)
        if len(extracted_kws) >= 12:
            break

    if not relevant_niches:
        relevant_niches = ["College & Youth Lifestyle", "Entertainment & Cinema", "Comedy & Sketches"]

    if "sunscreen" in text_low or "spf" in text_low:
        product_category = "Sunscreen & D2C Skincare"
        campaign_title = f"Sunscreen Launch ({age_group}) — Authentic Creator Mix"
    elif niche_scores:
        product_category = relevant_niches[0]
        campaign_title = f"{relevant_niches[0].split('&')[0].strip()} Campaign Strategy"
    else:
        product_category = "Consumer Brand Launch"
        campaign_title = "Multi-Creator Brand Campaign"

    target_audience = f"Ages {age_group}" + (" (College Students & Young Adults)" if any(w in text_low for w in ["college", "student", "campus"]) else " (Digital-First Consumers)")

    if budget_inr <= 250_000:
        tiers = ["Nano", "Micro"]
    elif budget_inr <= 1_500_000:
        tiers = ["Micro", "Mid"]
    else:
        tiers = ["Micro", "Mid", "Macro"]

    clarification_questions: list[str] = []
    if not budget_found:
        clarification_questions.append("What is your target INR campaign budget? (Defaulted to ₹10,00,000 for simulation.)")
    if len(niche_scores) == 0:
        clarification_questions.append("Which product category or content niche best matches your brand (e.g., Skincare, Tech, Fitness, Education)?")

    return ExtractedCampaignConstraints(
        campaign_title=campaign_title,
        product_category=product_category,
        target_audience=target_audience,
        age_group=age_group,
        region_focus=region_focus,
        budget_inr=budget_inr,
        budget_explicitly_provided=budget_found,
        objective_type=objective,
        relevant_niches=relevant_niches,
        extracted_keywords=extracted_kws[:12],
        desired_creator_tiers=tiers,
        clarification_needed=len(clarification_questions) > 0 and (not budget_found or len(niche_scores) == 0),
        clarification_questions=clarification_questions[:2],
        llm_mode=mode_label,
    )


def analyze_campaign_prompt(
    prompt: str,
    budget_override: Optional[int] = None,
    api_key_override: Optional[str] = None,
) -> ExtractedCampaignConstraints:
    """
    Parse campaign prompt using Gemini Interactions API (gemini-helium) when an API key is available,
    or deterministic NLP extraction otherwise. Always validates niches against canonical categories.
    """
    api_key = sanitize_api_key(api_key_override) or get_server_gemini_api_key()
    model_name = str(RUNTIME_OVERRIDES.get("gemini_model") or "gemini-helium").strip()

    if api_key:
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(
                api_key=api_key,
                http_options=types.HttpOptions(
                    timeout=12_000,
                    retry_options=types.HttpRetryOptions(attempts=1),
                ),
            )
            sys_prompt = (
                "Extract structured marketing campaign constraints from the brand manager brief. "
                f"Map relevant_niches strictly to choices from: {', '.join(CANONICAL_NICHES)}. "
                "Do NOT invent performance forecasts or numeric engagement predictions. "
                "Set clarification_needed=true ONLY if missing budget or missing product domain would materially alter creator selection."
            )
            interaction = client.interactions.create(
                model=model_name,
                input=f"{sys_prompt}\n\nCampaign Brief:\n{prompt}",
                timeout=12.0,
                response_format={
                    "type": "text",
                    "mime_type": "application/json",
                    "schema": GeminiNLUSchema.model_json_schema(),
                },
            )
            parsed = GeminiNLUSchema.model_validate_json(interaction.output_text)
            valid_niches = [n for n in parsed.relevant_niches if n in CANONICAL_NICHES]
            if not valid_niches:
                det = deterministic_parse_campaign(prompt, budget_override)
                valid_niches = det.relevant_niches

            final_budget = budget_override if budget_override is not None else max(25_000, parsed.budget_inr)
            return ExtractedCampaignConstraints(
                campaign_title=parsed.campaign_title,
                product_category=parsed.product_category,
                target_audience=parsed.target_audience,
                age_group=parsed.age_group,
                region_focus=parsed.region_focus,
                budget_inr=final_budget,
                budget_explicitly_provided=True if budget_override is not None else parsed.budget_explicitly_provided,
                objective_type=parsed.objective_type,
                relevant_niches=valid_niches[:4],
                extracted_keywords=parsed.extracted_keywords[:12],
                desired_creator_tiers=parsed.desired_creator_tiers or ["Micro", "Mid"],
                clarification_needed=parsed.clarification_needed and budget_override is None,
                clarification_questions=parsed.clarification_questions[:2],
                llm_mode=f"gemini_live ({model_name})",
            )
        except Exception as exc:
            return deterministic_parse_campaign(
                prompt,
                budget_override=budget_override,
                mode_label=f"deterministic_fallback (Gemini unavailable: {type(exc).__name__})",
            )

    return deterministic_parse_campaign(
        prompt,
        budget_override=budget_override,
        mode_label="deterministic_fallback (no GEMINI_API_KEY configured)",
    )


def _resolve_ordinal_creator(text_low: str, plan: CampaignPlan) -> Optional[str]:
    selected = plan.selected_creators
    if not selected:
        return None
    if any(k in text_low for k in ("top creator", "first creator", "1st creator", "#1")):
        return selected[0].creator_id
    if any(k in text_low for k in ("second creator", "2nd creator", "#2")) and len(selected) >= 2:
        return selected[1].creator_id
    if any(k in text_low for k in ("third creator", "3rd creator", "#3")) and len(selected) >= 3:
        return selected[2].creator_id
    if any(k in text_low for k in ("last creator", "bottom creator")):
        return selected[-1].creator_id
    if any(k in text_low for k in ("most expensive", "highest fee", "highest cost", "costliest")):
        return max(selected, key=lambda c: c.allocated_inr).creator_id
    if any(k in text_low for k in ("highest risk", "riskiest")):
        rank = {"HIGH_RISK_SIGNAL": 3, "ELEVATED_RISK_SIGNAL": 2, "INSUFFICIENT_EVIDENCE": 1, "LOW_RISK": 0}
        return max(selected, key=lambda c: (rank.get(c.auditor_risk_label, 0), -c.auditor_consistency_score)).creator_id
    if any(k in text_low for k in ("lowest engagement", "weakest engagement")):
        return min(selected, key=lambda c: c.predicted_engagement_rate_pct).creator_id
    return None


def deterministic_parse_revision_instruction(instruction: str, plan: CampaignPlan) -> dict[str, Any]:
    text = instruction.strip()
    low = text.lower()
    explicit_ids = [m.upper() for m in re.findall(r"\bCR-[A-Z0-9-]+\b", text, flags=re.IGNORECASE)]

    # 1. Explanation query check (e.g. "Explain why CR-IN-0001 was selected")
    is_explain = bool(re.search(r"\b(explain|why|reason|reasons|how was|how did|tell me about)\b", low)) and not bool(
        re.search(r"\b(reduce|cut|decrease|increase|raise|set budget|remove|exclude|drop|replace|swap|allocate|prioritize|switch|change)\b", low)
    )
    if is_explain:
        target_id = explicit_ids[0] if explicit_ids else _resolve_ordinal_creator(low, plan)
        return {
            "action_type": "explain",
            "interpretation_summary": f"Answer manager question grounded in live ML & agent evidence{' for ' + target_id if target_id else ''}.",
            "explain_creator_id": target_id,
            "new_budget_inr": None,
            "budget_delta_pct": None,
            "objective_type": None,
            "exclude_creator_ids": [],
            "pin_creator_ids": [],
            "priority_niches": [],
            "risk_tolerance": None,
            "max_creator_share_pct": None,
            "clarification_needed": False,
            "clarification_questions": [],
        }

    new_budget_inr: Optional[int] = None
    budget_delta_pct: Optional[float] = None
    objective_type: Optional[ObjectiveType] = None
    exclude_ids: list[str] = []
    pin_ids: list[str] = []
    priority_niches: list[str] = []
    risk_tolerance: Optional[Literal["strict", "moderate", "permissive"]] = None
    max_share_pct: Optional[float] = None

    # 2. Relative percentage budget adjustments (e.g. "reduced by 20%", "cut 15%", "increase by 25%")
    pct_down = re.search(r"\b(?:reduce|reduced|cut|lower|decrease|shrink|trim)[^\d%]{0,24}(\d+(?:\.\d+)?)\s*%", low)
    pct_up = re.search(r"\b(?:increase|increased|raise|boost|expand|grow)[^\d%]{0,24}(\d+(?:\.\d+)?)\s*%", low)
    if pct_down:
        budget_delta_pct = -float(pct_down.group(1))
        new_budget_inr = max(25_000, int(round(plan.total_budget_inr * (1.0 + budget_delta_pct / 100.0))))
    elif pct_up:
        budget_delta_pct = float(pct_up.group(1))
        new_budget_inr = min(100_000_000, int(round(plan.total_budget_inr * (1.0 + budget_delta_pct / 100.0))))
    else:
        parsed_budget, found_budget = parse_budget_inr(text)
        if found_budget:
            new_budget_inr = max(25_000, min(100_000_000, parsed_budget))

    # 3. Objective shift (e.g. "Prioritize engagement instead of reach")
    m_instead = re.search(r"(?:prioritize|focus on|maximize|optimize for|switch to)\s+(engagement|reach|balanced)", low)
    if m_instead:
        objective_type = m_instead.group(1)  # type: ignore[assignment]
    elif "instead of reach" in low or ("engagement" in low and ("instead" in low or "more authentic" in low)):
        objective_type = "engagement"
    elif "instead of engagement" in low or "more reach" in low or "maximize views" in low:
        objective_type = "reach"

    # 4. Creator removal / replacement
    is_replace = bool(re.search(r"\b(replace|swap)\b", low))
    is_remove = bool(re.search(r"\b(remove|exclude|drop|omit|kick)\b", low))
    is_include = bool(re.search(r"\b(include|add|pin|reconsider)\b", low))

    if is_replace:
        if len(explicit_ids) >= 2:
            exclude_ids.append(explicit_ids[0])
            pin_ids.append(explicit_ids[1])
        elif len(explicit_ids) == 1:
            exclude_ids.append(explicit_ids[0])
        else:
            ord_id = _resolve_ordinal_creator(low, plan)
            if ord_id:
                exclude_ids.append(ord_id)
            else:
                return {
                    "action_type": "clarification_needed",
                    "interpretation_summary": "Unclear which creator to replace.",
                    "clarification_needed": True,
                    "clarification_questions": [
                        f"Which selected creator should be replaced? Current roster IDs: {', '.join(c.creator_id for c in plan.selected_creators[:5])}."
                    ],
                }
    elif is_remove:
        if explicit_ids:
            exclude_ids.extend(explicit_ids)
        else:
            ord_id = _resolve_ordinal_creator(low, plan)
            if ord_id:
                exclude_ids.append(ord_id)
            else:
                return {
                    "action_type": "clarification_needed",
                    "interpretation_summary": "Unclear which creator to exclude.",
                    "clarification_needed": True,
                    "clarification_questions": [
                        f"Please specify the creator ID to exclude (for example, '{plan.selected_creators[0].creator_id if plan.selected_creators else 'CR-IN-0001'}') or say 'most expensive creator'."
                    ],
                }
    elif is_include and explicit_ids:
        pin_ids.extend(explicit_ids)

    # 5. Niche allocation emphasis ("allocate more budget to skincare creators")
    if any(w in low for w in ("niche", "category", "allocate", "more budget to", "focus on", "creators", "more to")):
        for niche, terms in NICHE_SYNONYMS.items():
            if niche.lower() in low or any(re.search(r"\b" + re.escape(t) + r"\b", low) for t in terms):
                if niche not in priority_niches:
                    priority_niches.append(niche)

    # 6. Risk / share cap adjustments
    if "strict" in low and "risk" in low:
        risk_tolerance = "strict"
    elif "permissive" in low and "risk" in low:
        risk_tolerance = "permissive"
    m_cap = re.search(r"(?:cap|share)[^\d%]{0,15}(\d{2})\s*%", low)
    if m_cap:
        max_share_pct = float(min(100, max(15, int(m_cap.group(1)))))

    has_change = any(
        [
            new_budget_inr is not None,
            objective_type is not None,
            len(exclude_ids) > 0,
            len(pin_ids) > 0,
            len(priority_niches) > 0,
            risk_tolerance is not None,
            max_share_pct is not None,
        ]
    )

    if not has_change:
        return {
            "action_type": "clarification_needed",
            "interpretation_summary": "Could not map instruction unambiguously to a budget, creator, niche, or objective change.",
            "clarification_needed": True,
            "clarification_questions": [
                "Specify an exact change such as a target INR budget (e.g., 'Reduce budget to ₹6,00,000'), a relative percentage ('Reduce budget by 20%'), a creator ID to exclude/replace, or a question ('Explain why CR-... was selected')."
            ],
        }

    parts = []
    if new_budget_inr is not None:
        parts.append(f"budget → ₹{new_budget_inr:,}")
    if objective_type is not None:
        parts.append(f"objective → {objective_type}")
    if exclude_ids:
        parts.append(f"exclude {', '.join(exclude_ids)}" + (" & auto-replace via MILP" if is_replace and not pin_ids else ""))
    if pin_ids:
        parts.append(f"include {', '.join(pin_ids)}")
    if priority_niches:
        parts.append(f"prioritize {', '.join(priority_niches)}")
    if risk_tolerance:
        parts.append(f"risk policy → {risk_tolerance}")
    if max_share_pct is not None:
        parts.append(f"cap → {max_share_pct:.0f}%")

    return {
        "action_type": "recalculate",
        "interpretation_summary": f"Apply structured plan updates: {'; '.join(parts)}.",
        "new_budget_inr": new_budget_inr,
        "budget_delta_pct": budget_delta_pct,
        "objective_type": objective_type,
        "exclude_creator_ids": list(dict.fromkeys(exclude_ids)),
        "pin_creator_ids": list(dict.fromkeys(pin_ids)),
        "priority_niches": priority_niches[:4],
        "risk_tolerance": risk_tolerance,
        "max_creator_share_pct": max_share_pct,
        "explain_creator_id": None,
        "clarification_needed": False,
        "clarification_questions": [],
    }


def parse_revision_instruction(
    instruction: str,
    plan: CampaignPlan,
    valid_creator_ids: set[str],
    api_key_override: Optional[str] = None,
) -> tuple[dict[str, Any], str]:
    """
    Interpret a manager's follow-up campaign revision instruction into validated parameters.
    Returns (parsed_action_dict, llm_mode_label). Never fabricates numerical predictions.
    """
    api_key = sanitize_api_key(api_key_override) or get_server_gemini_api_key()
    model_name = str(RUNTIME_OVERRIDES.get("gemini_model") or "gemini-helium").strip()

    if api_key:
        try:
            from google import genai
            from google.genai import types

            selected_ctx = [
                f"{c.creator_id} ({c.primary_niche}, {c.tier}, ₹{c.allocated_inr:,}, {c.auditor_risk_label})"
                for c in plan.selected_creators
            ]
            rejected_ctx = [
                f"{r.creator_id} ({r.primary_niche}, ₹{r.unit_cost_inr:,}, {r.auditor_risk_label}, {r.rejection_category})"
                for r in plan.rejected_alternatives
            ]
            client = genai.Client(
                api_key=api_key,
                http_options=types.HttpOptions(
                    timeout=12_000,
                    retry_options=types.HttpRetryOptions(attempts=1),
                ),
            )
            sys_prompt = (
                "You are parsing a campaign manager's follow-up instruction for an existing influencer campaign plan.\n"
                f"Current budget_inr: {plan.total_budget_inr}, current objective: {plan.constraints.objective_type}, "
                f"current niches: {', '.join(plan.constraints.relevant_niches)}.\n"
                f"Selected creators: {'; '.join(selected_ctx) or 'None'}.\n"
                f"Rejected alternatives: {'; '.join(rejected_ctx) or 'None'}.\n"
                f"Allowed canonical niches: {', '.join(CANONICAL_NICHES)}.\n"
                "Rules:\n"
                "1) Never invent or predict future views, engagement, or custom numbers.\n"
                "2) Set action_type='explain' when the manager asks why a creator or plan was chosen/rejected.\n"
                "3) Set action_type='clarification_needed' ONLY if the instruction is genuinely ambiguous (e.g., asks to remove/replace a creator without naming which one or giving positional cue).\n"
                "4) For percentage changes like 'reduce budget by 20%', set budget_delta_pct=-20 (and leave new_budget_inr null or exact rounded value).\n"
                "5) Map niches strictly to Allowed canonical niches."
            )
            interaction = client.interactions.create(
                model=model_name,
                input=f"{sys_prompt}\n\nManager Instruction:\n{instruction}",
                timeout=12.0,
                response_format={
                    "type": "text",
                    "mime_type": "application/json",
                    "schema": GeminiNLRevisionSchema.model_json_schema(),
                },
            )
            parsed = GeminiNLRevisionSchema.model_validate_json(interaction.output_text)

            valid_excl = [cid.upper() for cid in parsed.exclude_creator_ids if cid.upper() in valid_creator_ids]
            valid_pin = [cid.upper() for cid in parsed.pin_creator_ids if cid.upper() in valid_creator_ids and cid.upper() not in valid_excl]
            valid_niches = [n for n in parsed.priority_niches if n in CANONICAL_NICHES]
            exp_id = parsed.explain_creator_id.upper() if parsed.explain_creator_id and parsed.explain_creator_id.upper() in valid_creator_ids else None

            resolved_budget: Optional[int] = None
            if parsed.budget_delta_pct is not None and abs(parsed.budget_delta_pct) > 0.01:
                resolved_budget = max(25_000, min(100_000_000, int(round(plan.total_budget_inr * (1.0 + parsed.budget_delta_pct / 100.0)))))
            elif parsed.new_budget_inr is not None:
                resolved_budget = max(25_000, min(100_000_000, int(parsed.new_budget_inr)))

            res = {
                "action_type": parsed.action_type,
                "interpretation_summary": parsed.interpretation_summary,
                "new_budget_inr": resolved_budget,
                "budget_delta_pct": parsed.budget_delta_pct,
                "objective_type": parsed.objective_type,
                "exclude_creator_ids": valid_excl,
                "pin_creator_ids": valid_pin,
                "priority_niches": valid_niches[:4],
                "risk_tolerance": parsed.risk_tolerance,
                "max_creator_share_pct": (
                    float(min(100.0, max(15.0, parsed.max_creator_share_pct)))
                    if parsed.max_creator_share_pct is not None
                    else None
                ),
                "explain_creator_id": exp_id,
                "clarification_needed": parsed.clarification_needed or parsed.action_type == "clarification_needed",
                "clarification_questions": parsed.clarification_questions[:2],
            }
            # Guard against degenerate empty recalculate returned by model
            if res["action_type"] == "recalculate" and not any(
                [
                    res["new_budget_inr"] is not None,
                    res["objective_type"] is not None,
                    res["exclude_creator_ids"],
                    res["pin_creator_ids"],
                    res["priority_niches"],
                    res["risk_tolerance"] is not None,
                    res["max_creator_share_pct"] is not None,
                ]
            ):
                return deterministic_parse_revision_instruction(instruction, plan), f"deterministic_fallback (no actionable delta from {model_name})"
            return res, f"gemini_live ({model_name})"
        except Exception as exc:
            det = deterministic_parse_revision_instruction(instruction, plan)
            return det, f"deterministic_fallback (Gemini unavailable: {type(exc).__name__})"

    return deterministic_parse_revision_instruction(instruction, plan), "deterministic_fallback (no GEMINI_API_KEY configured)"
