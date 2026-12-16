import { capabilities } from '@/lib/motionPrototype/commercialContent';

export function ProductEvidence({ capability }: { capability: (typeof capabilities)[number]['id'] }) {
  const item = capabilities.find(entry => entry.id === capability);
  if (!item) return null;
  return <figure className="commercial-evidence">
    <a href={item.image} target="_blank" rel="noreferrer" aria-label={`Open full-size ${item.title} interface`}>
      <img src={item.image} width="1250" height="760" alt={item.alt} />
    </a>
    <figcaption>{'note' in item ? item.note : `${item.title} · Synthetic demonstration`} <span aria-hidden="true">↗</span></figcaption>
  </figure>;
}
