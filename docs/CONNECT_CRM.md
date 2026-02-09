# Connecting WebRep to Your CRM & Tools

WebRep allows you to automatically send leads captured by your AI agents to your CRM (like HubSpot, Salesforce) or other tools via Webhooks.

## 1. Webhook Integration

Webhooks allow you to receive real-time data whenever a lead is captured. You can use this to connect to thousands of apps using automation platforms like Zapier, Make (formerly Integromat), or n8n.

### Setting up a Webhook
1. Go to your **Agent Dashboard**.
2. Navigate to the **Integrations** tab.
3. Select the agent you want to configure.
4. Under **Webhook Configuration**, enter your destination URL.
5. Toggle **Send New Leads** to ON.
6. Click **Save Changes**.

### Webhook Payload Format
When a lead is captured, WebRep sends a `POST` request to your configured URL with the following JSON body:

```json
{
  "event": "lead_captured",
  "timestamp": "2023-10-27T10:00:00.000Z",
  "lead": {
    "name": "John Doe",
    "email": "john@example.com",
    "phone": "+15551234567",
    "company": "Example Corp",
    "interest": "Pricing information",
    "capturedAt": "2023-10-27T09:55:00.000Z",
    "conversationId": "550e8400-e29b-41d4-a716-446655440000"
  }
}
```

### Guide: Connecting to Zapier
If you don't have a direct webhook endpoint, you can use Zapier to route leads to Gmail, Google Sheets, Slack, etc.

1. **Create a Zap**: Choose **Webhooks by Zapier** as the Trigger.
2. **Event**: Select **Catch Hook**.
3. **Copy URL**: Zapier will give you a unique `https://hooks.zapier.com/...` URL.
4. **Paste in WebRep**: Paste this URL into the WebRep Integrations page.
5. **Test**: Start a chat with your agent and provide your name/email to trigger a lead capture.
6. **Verify**: Check Zapier to see the incoming data.
7. **Action**: Set up your desired action (e.g., "Create Row in Google Sheets", "Send Email in Gmail").

## 2. HubSpot Integration (Direct)

WebRep has a built-in integration with HubSpot.

### Prerequisites
- Your WebRep instance must be configured with a HubSpot API Key by your administrator (server-side environment variable `HUBSPOT_API_KEY`).

### How it works
- Once enabled, leads are automatically synced to your HubSpot contacts.
- If a contact with the same email already exists, it will be updated.
- A note is added to the contact's timeline with details about the conversation.

### Troubleshooting
- **Not Syncing?** Check the "Integrations" page status. If it says "Not Configured", contact your support team to add the API key.
- **Duplicates?** WebRep matches contacts by email address to prevent duplicates.
