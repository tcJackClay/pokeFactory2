export interface SpriteCandidates {
  cacheKey: string;
  urls: string[];
}

type WarmSprite = {
  refs: number;
  image?: HTMLImageElement;
  ready?: string;
  urgent: boolean;
};

// A battle keeps a small number of decoded images alive. Outside battle we
// only remember the winning URL. Multiple consumers share a pending decode.
export function createSpriteWarmup(
  resolved: (key: string, url: string) => void,
  failed: (url: string) => void,
  unavailable: (url: string) => boolean,
) {
  const loading = new Map<string, WarmSprite>();

  async function prepare({ cacheKey, urls }: SpriteCandidates, entry: WarmSprite) {
    for (const url of urls) {
      if (unavailable(url)) continue;
      const img = new Image();
      entry.image = img;
      img.decoding = 'async';
      img.fetchPriority = entry.urgent ? 'high' : 'auto';
      const loaded = await new Promise<boolean>((resolve) => {
        img.onload = () => resolve(true);
        img.onerror = () => resolve(false);
        img.src = url;
      });
      img.onload = img.onerror = null;
      if (!loaded) {
        failed(url);
        continue;
      }
      // Safari may reject decode() for an already displayable image.
      try {
        await img.decode?.();
      } catch {
        if (!img.naturalWidth) {
          failed(url);
          continue;
        }
      }
      entry.ready = url;
      resolved(cacheKey, url);
      break;
    }
    if (!entry.refs || !entry.ready) loading.delete(cacheKey);
  }

  function warm(items: SpriteCandidates[], retain: boolean) {
    const held = new Set<WarmSprite>();
    for (const item of items) {
      if (!item.urls.length) continue;
      let entry = loading.get(item.cacheKey);
      if (!entry) {
        entry = { refs: 0, urgent: false };
        loading.set(item.cacheKey, entry);
        void prepare(item, entry);
      }
      if (retain && !held.has(entry)) {
        held.add(entry);
        entry.refs++;
      }
    }
    return () => {
      for (const entry of held) entry.refs--;
      held.clear();
      for (const [key, entry] of loading) {
        if (!entry.refs && entry.ready) loading.delete(key);
      }
    };
  }
  return {
    warm,
    ready: (key: string, url: string) => loading.get(key)?.ready === url,
    prioritize(key: string) {
      const entry = loading.get(key);
      if (!entry || entry.ready) return;
      entry.urgent = true;
      if (entry.image) entry.image.fetchPriority = 'high';
    },
  };
}
