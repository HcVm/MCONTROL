export interface CapturedWebhook {
  id: string;
  receivedAt: string;
  method: string;
  path: string;
  headers: Record<string, any>;
  query: Record<string, any>;
  body: any;
}

class WebhookListenerManager {
  private queue: CapturedWebhook[] = [];
  private maxItems = 100;

  add(webhook: Omit<CapturedWebhook, 'id' | 'receivedAt'>) {
    const item: CapturedWebhook = {
      ...webhook,
      id: Math.random().toString(36).substring(2, 9),
      receivedAt: new Date().toISOString()
    };
    this.queue.unshift(item); // newest first
    if (this.queue.length > this.maxItems) {
      this.queue.pop();
    }
  }

  get() {
    return this.queue;
  }

  clear() {
    this.queue = [];
  }
}

export const webhookListenerManager = new WebhookListenerManager();
