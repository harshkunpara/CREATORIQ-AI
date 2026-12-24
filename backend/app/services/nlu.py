"""
Natural Language Understanding (NLU) Service for Campaign Command Center.
Uses google-genai (>=3.8.0) Interactions API with strict Pydantic JSON schema when GEMINI_API_KEY
is available, and falls back transparently to a deterministic NLP parser when unconfigured.
Never fabricates numerical performance predictions.
"""

from __future__ import annotations

import re
from typing import Optional

from pydantic import BaseModel, Field

from backend.app.config import RUNTIME_OVERRIDES, get_server_gemini_api_key, sanitize_api_key
from backend.app.schemas import ExtractedCampaignConstraints, ObjectiveType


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


def parse_budget_inr(text: str) -> tuple[int, bool]:
    low = text.lower().replace(",", "").replace(" ", "")
    # Match crore (e.g. 1cr, 1.5crore)
    m_cr = re.search(r"(?:₹|rs\.?|inr)?(\d+(?:\.\d+)?)\s*(?:cr|crore)\b", text.lower().replace(",", ""))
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

    # Match standalone 6-8 digit number near 'budget'
    m_budget_num = re.search(r"budget[^\d]{0,18}([\d,]{5,12})", text.lower())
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

    # Detect objective
    if any(w in text_low for w in ["reach", "awareness", "impressions", "eyeballs", "views", "launch awareness"]):
        if any(w in text_low for w in ["engagement", "authentic", "comments", "community", "interaction"]):
            objective: ObjectiveType = "balanced"
        else:
            objective = "reach"
    elif any(w in text_low for w in ["engagement", "authentic", "interaction", "comments", "likes", "community", "conversion"]):
        objective = "engagement"
    else:
        objective = "balanced"

    # Age group extraction
    age_m = re.search(r"\b(\d{2}\s*[-–to]+\s*\d{2})\b", prompt)
    age_group = age_m.group(1).replace("–", "-").replace(" ", "") if age_m else ("18-25" if any(w in text_low for w in ["college", "student", "youth", "gen z"]) else "18-34")

    # Region focus
    if any(w in text_low for w in ["us ", "usa", "united states", "american"]):
        region_focus = "Global / US + India"
    elif any(w in text_low for w in ["uk", "london", "britain", "europe"]):
        region_focus = "Global / UK + India"
    else:
        region_focus = "India (Primary)"

    # Score matching niches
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

    # Also grab salient capitalized/product words from prompt
    extra_tokens = re.findall(r"[a-zA-Z]{4,}", text_low)
    stop = {"with", "have", "want", "that", "this", "from", "your", "their", "brand", "launching", "marketing", "budget", "target", "audience", "years", "maximum", "authentic", "engagement", "campaign", "creators"}
    for tok in extra_tokens:
        if tok not in stop and tok not in extracted_kws:
            extracted_kws.append(tok)
        if len(extracted_kws) >= 12:
            break

    if not relevant_niches:
        relevant_niches = ["College & Youth Lifestyle", "Entertainment & Cinema", "Comedy & Sketches"]

    # Product category & title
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

            client = genai.Client(api_key=api_key)
            sys_prompt = (
                "Extract structured marketing campaign constraints from the brand manager brief. "
                f"Map relevant_niches strictly to choices from: {', '.join(CANONICAL_NICHES)}. "
                "Do NOT invent performance forecasts or numeric engagement predictions. "
                "Set clarification_needed=true ONLY if missing budget or missing product domain would materially alter creator selection."
            )
            interaction = client.interactions.create(
                model=model_name,
                input=f"{sys_prompt}\n\nCampaign Brief:\n{prompt}",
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
