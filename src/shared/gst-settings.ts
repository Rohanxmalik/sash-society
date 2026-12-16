import { clientConfig } from "./client-config";
import type { GstSettings } from "./gst";

export function gstSettings(): GstSettings | null {
  const { gstin } = clientConfig.society;
  return gstin ? { gstin, ...clientConfig.gst } : null;
}
