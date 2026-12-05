import { Clock3, Mail } from "lucide-react";

import { Card } from "@/components/ui/card";

import { pageMetadata } from "@/lib/search";

export const metadata = pageMetadata("/contact");

export default function ContactPage() {
  return (
    <section className="min-h-[calc(100vh-17rem)] bg-slate-50 px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <div className="text-center">
          <h1 className="text-4xl font-black tracking-tight text-slate-950">
            Contact Pixworks
          </h1>
          <p className="mt-4 text-base text-slate-600">
            Product help, billing questions, and enterprise inquiries all start
            here.
          </p>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <Card className="p-7">
            <Mail className="size-6 text-blue-600" />
            <h2 className="mt-5 font-black text-slate-950">Email us</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Send product, account, billing, or enterprise questions to:
            </p>
            <a
              className="mt-4 inline-block font-bold text-blue-700 hover:underline"
              href="mailto:contact@pixworks.io"
            >
              contact@pixworks.io
            </a>
          </Card>
          <Card className="p-7">
            <Clock3 className="size-6 text-blue-600" />
            <h2 className="mt-5 font-black text-slate-950">Response time</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              We typically reply within 24–48 hours. Include your task details
              and account email so we can investigate faster.
            </p>
          </Card>
        </div>
      </div>
    </section>
  );
}
