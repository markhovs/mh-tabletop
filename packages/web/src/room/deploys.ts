/**
 * Which deploy of the server a page was made for. A page and its server are
 * deployed together, so the first deploy the page reaches counts as its own.
 */
export interface DeployWatch {
  /** True for a deploy other than the page's own: the server was updated since it loaded. */
  isNew(version: string): boolean;
}

export function deployWatch(): DeployWatch {
  let own: string | null = null;
  return {
    isNew(version) {
      own ??= version;
      return version !== own;
    },
  };
}
