# Integration Feature Developer Guide

This document outlines the internal implementation of the Webhook and CRM integration features in WebRep.

## Architecture

The integration logic is primarily handled in two places:
1. **`lib/services/aiAgent.ts`**: Handles the trigger. When a lead is captured during a chat, it calls `sendLeadNotifications` to dispatch data to webhooks and CRMs.
2. **`lib/services/crmService.ts`**: A dedicated service class that encapsulates CRM API interactions (currently HubSpot).

### Data Flow
1. **Lead Capture**: `AIAgentService.chat` detects intent or extracts lead data -> saves to `leads` table.
2. **Notification Trigger**: `AIAgentService.sendLeadNotifications` is called with the `leadId`.
3. **Webhook Dispatch**: Checks `agent.settings.webhookUrl`. If present, POSTs JSON payload. Updates `leads.sent_to_webhook` = true.
4. **CRM Sync**: Checks `agent.settings.crmEnabled` AND `CRMService.isHubSpotConfigured()`. Matches/creates contact in HubSpot. Updates `leads.crm_synced` = true.

## Configuration Keys

The following environment variables are required for integrations:

| Variable | Description | Required For |
|----------|-------------|--------------|
| `HUBSPOT_API_KEY` | Private App Access Token from HubSpot | HubSpot Integration |

## Key Files & Endpoints

- **`lib/services/crmService.ts`**:
    - `syncToHubSpot(leadData, agentName)`: Main entry point.
    - `fetchWithRetry()`: Handles API rate limits and retries.
- **`app/api/v2/webhooks/route.ts`**:
    - `POST /api/v2/webhooks/send-lead`: Endpoint to manually trigger a webhook send (used for testing or re-sending).
    - `PUT /api/v2/webhooks/test`: Endpoint to test a webhook URL with dummy data.
- **`app/api/v2/crm/route.ts`**:
    - `GET /api/v2/crm/status`: Returns whether HubSpot is configured and connected.
    - `PUT /api/v2/crm/sync-lead`: Endpoint to manually sycn a lead (e.g., retry logic).

## Extending for New Integrations

To add a new CRM (e.g., Salesforce):

1. **Update `CRMService`**:
   - Add configuration check (e.g., `isSalesforceConfigured`).
   - Add `syncToSalesforce` method matching the signature of `syncToHubSpot`.
2. **Update `AIAgentService`**:
   - In `sendLeadNotifications`, add the logic to call your new sync method based on settings.
3. **Database**:
   - `leads` table already has `crm_synced` and `crm_sync_id`. You might need to add `salesforce_id` if supporting multiple CRMs simultaneously, or store a JSON map of external IDs.

## Database Schema

Relevant columns in `leads` table:
- `webhook_sent_at` (timestamptz)
- `sent_to_webhook` (boolean)
- `crm_synced` (boolean)
- `crm_sync_id` (text) - Stores the external CRM ID (e.g., HubSpot Contact ID)
