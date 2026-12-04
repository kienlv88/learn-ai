import { createClient } from "@/lib/supabase/server";
import type { ClassMaterialRow } from "@/types/database.types";
import type { EnrichedMaterialItem } from "@/components/classroom/MaterialsLibrary";

export async function enrichMaterialsWithSignedUrls(
  materials: ClassMaterialRow[]
): Promise<EnrichedMaterialItem[]> {
  if (materials.length === 0) return [];

  const storagePaths = materials
    .map((m) => m.storage_path)
    .filter((p): p is string => Boolean(p));

  const signedUrlMap = new Map<string, string>();

  if (storagePaths.length > 0) {
    const supabase = await createClient();
    const { data } = await supabase.storage
      .from("class-materials")
      .createSignedUrls(storagePaths, 60 * 60 * 2); // 2 hours

    data?.forEach((entry) => {
      if (entry.path && entry.signedUrl) {
        signedUrlMap.set(entry.path, entry.signedUrl);
      }
    });
  }

  return materials.map((m) => ({
    id: m.id,
    class_id: m.class_id,
    title: m.title,
    description: m.description,
    material_type: m.material_type,
    resolvedUrl: m.storage_path
      ? (signedUrlMap.get(m.storage_path) ?? m.file_url)
      : m.file_url,
    storage_path: m.storage_path,
    file_name: m.file_name,
    file_size: m.file_size,
    created_at: m.created_at,
  }));
}
