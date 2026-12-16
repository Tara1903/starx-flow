import { Metadata } from "next";
import { SEO_CONFIG, getCanonicalUrl } from "@/lib/seoConfig";
import { ContactClient } from "./ContactClient";
import { JsonLd, webPageSchema } from "@/components/seo/SchemaMarkup";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Contact the StarX Flow team for workspace onboarding, product walkthroughs, and technical support.",
  alternates: {
    canonical: getCanonicalUrl("/contact"),
  },
};

export default function ContactPage() {
  return (
    <>
      <JsonLd
        data={webPageSchema(
          getCanonicalUrl("/contact"),
          "Contact StarX Flow",
          "Contact the StarX Flow team for workspace onboarding, product walkthroughs, and technical support.",
        )}
      />
      <ContactClient />
    </>
  );
}
