import { createHash } from "node:crypto";

// A namespace, not an access token. Signed upload URLs are still required.
export function productPhotoNamespace(owner: string) {
  return createHash("sha256").update(owner).digest("hex").slice(0, 24);
}

export function isOwnedPhotoPath(owner: string, path: string) {
  return new RegExp(`^/objects/uploads/${productPhotoNamespace(owner)}/[a-f0-9-]{36}$`).test(path);
}
