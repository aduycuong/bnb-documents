# Classify

Assign each collected item to one or more admin-managed topics using an LLM classifier.

## Topics

Admin maintains the topic list. Topics are the only classification dimension — industry, news group, and entity distinctions are expressed as topics.

New topics are not created by the classifier on the fly. They are either added directly by admin, or generated automatically by a background job when the pending queue grows large enough.

## Classification flow

1. After scoring, an LLM classifier reads each item and selects matching topics from the current list.
2. If one or more topics match, the item is assigned immediately with a confidence score.
3. If no topic matches, the item enters the **pending queue** to await a future classification attempt.

## Pending queue

Items that could not be matched sit in the pending queue with an expiry deadline.

- When the pending count reaches a configured threshold, a background job analyses the accumulated items, clusters them by theme, auto-creates new topics, assigns matching items, and notifies admin.
- Items that remain past their expiry deadline are deleted along with all their chunks.

## Classification confidence

Each topic assignment carries a confidence score from the LLM (0.0–1.0). Low-confidence assignments are visible to admin for optional review.
