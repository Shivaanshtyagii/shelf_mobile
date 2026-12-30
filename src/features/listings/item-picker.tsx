import { Choices } from "@/ui/field";
import type { CatalogItem } from "./data";

type Picked = { category: string; subcategory: string; item: string };

/** Category, then type, then item. The caller decides what a new category or type clears below it. */
export function ItemPicker({ catalog, category, subcategory, item, onPick }: Picked & {
  catalog: CatalogItem[]; onPick: (level: keyof Picked, value: string) => void;
}) {
  const inCategory = catalog.filter(row => row.category === category);
  const items = inCategory.filter(row => row.subcategory === subcategory);
  return (
    <>
      <Choices title="Category" options={[...new Set(catalog.map(row => row.category))]} value={category} onChange={value => onPick("category", value)} />
      <Choices key={"type " + category} title="Type" options={[...new Set(inCategory.map(row => row.subcategory))]} value={subcategory} onChange={value => onPick("subcategory", value)} />
      <Choices key={"item " + category + subcategory} title="Item" options={items.map(row => row.code)} labels={Object.fromEntries(items.map(row => [row.code, row.item]))}
        value={item} onChange={value => onPick("item", value)} />
    </>
  );
}
