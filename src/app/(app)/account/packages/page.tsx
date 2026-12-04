import { redirect } from "next/navigation";

// Customers no longer buy stars: they earn points on delivered orders. Old links land on the points page.
export default function PackagesPage(): never {
  redirect("/account/stars");
}
