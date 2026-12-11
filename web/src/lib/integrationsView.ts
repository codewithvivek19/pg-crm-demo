// What the Integrations page may see: masked secrets, flags, non-secret settings.
import 'server-only';
import { integrations, storageNote } from './integrations';
import { bolnaConfigured, demoPhones, mask, waProvider } from './providers/config';

export function integrationView() {
  const c = integrations();
  const { meta, openwa } = c.whatsapp;
  return {
    whatsapp: {
      provider: c.whatsapp.provider, active: waProvider(),
      meta: {
        tokenSet: !!meta.token, token: mask(meta.token), phoneNumberId: meta.phoneNumberId, wabaId: meta.wabaId, version: meta.version,
        ackTemplate: meta.ackTemplate, ackLang: meta.ackLang, ackParams: meta.ackParams, verifyToken: meta.verifyToken,
      },
      openwa: { url: openwa.url, apiKeySet: !!openwa.apiKey, apiKey: mask(openwa.apiKey), sessionName: openwa.sessionName, publicUrl: openwa.publicUrl, webhookToken: openwa.webhookToken },
    },
    bolna: {
      configured: bolnaConfigured(), apiKeySet: !!c.bolna.apiKey, apiKey: mask(c.bolna.apiKey), agentId: c.bolna.agentId,
      fromNumber: c.bolna.fromNumber, webhookSecret: c.bolna.webhookSecret,
    },
    liveFor: c.liveFor,
    demoPhones: demoPhones(),
    storage: storageNote(),
  };
}
export type IntegrationView = ReturnType<typeof integrationView>;
