import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import { toggleFavoriteAction } from "./actions";

/** Server-rendered heart: works without JavaScript; a visitor who is not signed in is sent to log in first. */
export function FavoriteButton({ merchantId, favorite, className }: { merchantId: string; favorite: boolean; className?: string }) {
  return (
    <form action={toggleFavoriteAction}>
      <input type="hidden" name="merchantId" value={merchantId} />
      <button type="submit" aria-pressed={favorite} className={cn(className, favorite && "border-accent bg-accent/15 text-accent")}>
        <Icon name="heart" className={cn("size-4", favorite && "fill-current")} />
        {favorite ? "في المفضلة" : "ضيف للمفضلة"}
      </button>
    </form>
  );
}
