import { Suspense } from "react";
import type { Metadata } from "next";
import { SiteNav } from "@/components/site/SiteNav";
import { BALL_IMG } from "@/lib/img";
import { BookFromQuery } from "./BookFromQuery";

export const metadata: Metadata = { title: "Book the court" };

export default function BookPage() {
  return (
    <>
      <link rel="prefetch" as="image" href={BALL_IMG} />
      <SiteNav />
      <Suspense fallback={<div className="min-h-dvh" />}>
        <BookFromQuery />
      </Suspense>
    </>
  );
}
