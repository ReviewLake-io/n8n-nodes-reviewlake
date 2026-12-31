# ReviewLake n8n node: Google reviews, Tripadvisor, Booking.com and 50+ sites

This is an [n8n](https://n8n.io) community node for the [ReviewLake reviews API](https://docs.reviewlake.io/?utm_source=github&utm_medium=n8n-nodes-reviewlake).
Start a workflow when a location gets a new review, or read the reviews of every location you
monitor. Reviews from Google, Tripadvisor, Booking.com and 50+ other review sites come in one format.

**[Get an API key](https://reviewlake.io/contact?utm_source=github&utm_medium=n8n-nodes-reviewlake)** · [Docs](https://docs.reviewlake.io/?utm_source=github&utm_medium=n8n-nodes-reviewlake) · [API reference](https://docs.reviewlake.io/api-reference?utm_source=github&utm_medium=n8n-nodes-reviewlake) · [Review sites](https://docs.reviewlake.io/guides/sites?utm_source=github&utm_medium=n8n-nodes-reviewlake)

30 days free, on up to 5 locations across 3 review sites. No card needed.

## Installation

In n8n, go to **Settings > Community Nodes > Install** and enter `n8n-nodes-reviewlake`. See n8n's
[installation guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Credentials

Create an API key on the [API keys](https://app.reviewlake.io/api-keys) page of your ReviewLake
dashboard and paste it into a new **ReviewLake API** credential.

## ReviewLake Trigger

Starts the workflow when something happens to your listings:

| Event | When |
|---|---|
| New Reviews | A check found new reviews |
| Updated Reviews | Reviews were edited or got an owner reply |
| History Loaded | A new listing's past reviews finished loading |
| Listing Failed | A listing failed 3 checks in a row |

Activating the workflow creates the webhook in ReviewLake and deactivating it removes it. The node
checks the signature of every event. Your n8n needs a public `https` address.

- An event carries up to 100 reviews. When `has_more` is true, pass its `job_id` to
  **ReviewLake > Job > Get Many Reviews** to get them all, as the example below does.
- An event can arrive more than once. Save reviews by `review_id`, so a repeat is harmless.
- **Split Out Reviews** gives you one item per review instead of one per event.

## ReviewLake

| Resource | Operations |
|---|---|
| Review | Get Many: by location, site, rating or date |
| Location | Create, Get, Get Many, Update, Delete, Check for New Reviews |
| Job | Get, Get Many Reviews |

**Simplify** returns the ten fields most workflows need; turn it off for the whole review.
**Location > Get Many** returns up to 500 locations, the most the API gives in one call.

## Google review automation: low ratings to Slack

Import [`examples/low-rating-to-slack.json`](examples/low-rating-to-slack.json) into n8n, pick your
credentials and your channel. Each new review with 3 stars or fewer, from any site, is posted to Slack.

## Review sites

[Google](https://reviewlake.io/sources/google-reviews-api?utm_source=github&utm_medium=n8n-nodes-reviewlake),
[Tripadvisor](https://reviewlake.io/sources/tripadvisor-reviews-api?utm_source=github&utm_medium=n8n-nodes-reviewlake),
[Booking.com](https://reviewlake.io/sources/booking-com-reviews-api?utm_source=github&utm_medium=n8n-nodes-reviewlake),
[Trustpilot](https://reviewlake.io/sources/trustpilot-reviews-api?utm_source=github&utm_medium=n8n-nodes-reviewlake)
and more: see [supported sites](https://docs.reviewlake.io/guides/sites?utm_source=github&utm_medium=n8n-nodes-reviewlake). Every rating is on a 0 to 5 scale.

## Compatibility

Tested with n8n 2.50. No runtime dependencies.

## Resources

- [ReviewLake documentation](https://docs.reviewlake.io/?utm_source=github&utm_medium=n8n-nodes-reviewlake)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)
- Questions? [hello@reviewlake.io](mailto:hello@reviewlake.io)

## Development

```sh
npm install
npm run dev    # n8n with the node loaded
npm run lint   # n8n's rules for verified nodes
npm test       # the contract tests read the public OpenAPI file
```

## Licence

[MIT](LICENSE.md)
