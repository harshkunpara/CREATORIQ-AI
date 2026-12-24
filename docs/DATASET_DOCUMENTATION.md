# Dataset Documentation — CREATORIQ AI

This document records every public dataset ingested by `data/fetch_and_clean.py`, including its source, license, collection window, schema definitions, preprocessing, missing-value handling, anonymization policy, and limitations.

## 1. Sources & Licensing

| Dataset | Source / Mirror | License | Scope |
|---|---|---|---|
| YouTube Trending Video Statistics (`IN`, `US`, `GB`) | `datasnaek/youtube-new` (Kaggle) via `hammadfarooq-ai/Trending-YouTube-Video-Statistics` | **CC0 1.0 Public Domain** | Daily historical trending snapshots (Nov 2017 – Jun 2018) with `publish_time`, `views`, `likes`, `dislikes`, `comment_count`, `category_id`, `tags`, `title`, `description` |
| YouTube Trending Video Dataset (`IN`) | `rsrishav/youtube-trending-video-dataset` (Kaggle) via `harshitjain-hj/Youtube-Trend-Analysis` | **CC0 1.0 Public Domain** | Indian trending snapshots (Aug 2020 – Oct 2020) with `publishedAt`, `view_count`, `likes`, `comment_count`, `categoryId`, `tags`, `title`, `description` |
| Dexfluence Indian Creator Index (`stats.json`, `creators.jsonl`) | `Shikha180224/dexfluence-indian-creator-index` (Hugging Face) | **CC-BY-4.0** (Attribution: Dexfluence, dexfluence.com, Indian Creator Index 2026) | Indian creator benchmarks: Q2 2026 INR integration rate cards by tier, tier engagement rate medians, QoQ niche growth, fake-follower prevalence benchmarks, and top 5,000 public creator follower/authenticity records |

**Zero Scraping Guarantee:** No restricted platform APIs or private user profiles are scraped; no access controls are bypassed.

## 2. Anonymization Policy

Per EnCode 2027 submission guidelines, **all creator identifiers are anonymized**:
- Raw `channel_title`, `channelTitle`, `channelId`, `handle`, and `thumbnail_link` fields are **stripped** before saving `data/processed/posts_clean.parquet` and `data/processed/creators_profile.parquet`.
- Creators are represented exclusively by deterministic region-indexed IDs (`CR-IN-0001`, `CR-US-0042`, `CR-GB-0018`, etc.) and semantic niche labels (`Skincare & Beauty Creator (CR-IN-0014)`).
- Raw `video_id` strings are replaced with truncated SHA-256 hashes (`post_id`).

## 3. Feature Definitions & Preprocessing

### Post-Level Table (`posts_clean.parquet`)
- `post_id`: 12-char SHA-256 digest of `(creator_id, raw_video_id)`
- `creator_id`: Anonymized creator ID
- `publish_dt`: UTC timestamp when the video was published (used strictly for chronological train/calibration/test splitting)
- `region`: `IN`, `US`, or `GB`
- `category_name` / `niche`: Official YouTube category + rule-matched marketing niche (`Skincare & Beauty`, `College & Youth Lifestyle`, `Tech & Gadgets`, `Fitness & Wellness`, `Food & Culinary`, `Education & Career`, `Finance & Business`, `Fashion & Style`, `Gaming & Esports`, `Travel & Vlogs`, `Comedy & Sketches`, `Music & Pop Culture`, `Entertainment & Cinema`)
- `views`, `likes`, `comment_count`: Deduplicated maximum observed mature post totals across trending snapshots
- `engagements`: `likes + comment_count` (resilient to post-2021 public dislike removal)
- `engagement_rate`: `(likes + comment_count) / max(views, 1)` capped at `0.50`
- Pre-publish creative signals: `title_len`, `tag_count`, `description_len`, `has_description`, `title_has_question`, `title_has_number`, `publish_hour`, `publish_dayofweek`, `publish_month`

### Missing Values & Cleaning
- Duplicate daily snapshots of the same `video_id` are collapsed to 1 row per unique post (`max(views/likes/comment_count)`), eliminating multi-snapshot target leakage.
- Rows missing `publish_dt`, `channel_title`, or with `views <= 0` or `video_error_or_removed = True` are dropped.
- Missing `tags` (`[none]`) and missing `description` values are normalized to empty strings before computing lengths. Exact pre-clean null counts are logged in `data/processed/dataset_manifest.json`.

## 4. Simulated Commercial Pricing & Limitations

1. **Trending Selection Bias:** Public YouTube trending datasets capture videos that reached trending lists rather than random low-reach uploads; absolute view forecasts reflect creator performance on trending-eligible content.
2. **Follower Estimation (`follower_source`):** Creators matched directly against Dexfluence (`dexfluence_matched`) retain real public follower counts; unmatched channels receive an explicit `view_calibrated_proxy` estimated via log-log regression fitted on matched channels.
3. **Simulated INR Pricing (`estimated_cost_inr`):** Brand sponsorship deal prices are private and non-public. All INR prices are explicitly simulated from **Dexfluence Q2 2026 India Creator Rate Card benchmarks (CC-BY-4.0)** and labeled in UI cards, API payloads, and PDF reports.
4. **Temporal Separation:** Historical post training & chronological evaluation cover 2017–2020 post records, while Q2 2026 Indian market growth priors are explicitly tagged as benchmark overlays.
