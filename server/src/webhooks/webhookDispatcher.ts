export interface WebhookPayload {
  projectName: string;
  timestamp: string;
  event: 'migration_success' | 'branch_checkout';
  details: {
    environment?: string;
    migrationId?: string;
    branchName?: string;
    status: 'success' | 'failed';
    error?: string;
  };
}

export async function dispatchWebhook(url: string, payload: WebhookPayload): Promise<boolean> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mission-Control-Webhook'
      },
      body: JSON.stringify(payload)
    });
    
    if (response.ok) {
      console.log(`Webhook dispatched successfully to ${url}`);
      return true;
    } else {
      console.error(`Webhook target ${url} returned status: ${response.status}`);
      return false;
    }
  } catch (err: any) {
    console.error(`Failed to dispatch webhook to ${url}:`, err.message);
    return false;
  }
}
