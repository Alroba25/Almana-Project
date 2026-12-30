import { serializeJsonLd, type JsonLdObject } from '@/lib/structured-data';

interface JsonLdProps {
  readonly data: JsonLdObject | readonly JsonLdObject[];
}

export function JsonLd({ data }: JsonLdProps) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
