/** Joins truthy class names. Keeps Tailwind class lists readable without extra dependencies. */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
