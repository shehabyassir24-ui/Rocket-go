import { redirect } from "next/navigation";

// Drivers use Rocket for free: there is no package to buy. Old links land on the driver home.
export default function DriverPackagePage(): never {
  redirect("/driver");
}
