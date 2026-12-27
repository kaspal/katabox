// The teacher's import of results files, started on Practice or on the classroom's page.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ClassImport } from "@/bindings";
import { api } from "@/lib/api";

export const LAST_IMPORT = ["class-import"] as const;
/** Choosing and importing results files. What came of it stays for the classroom's page,
 * also when the import started on Practice; `onDone` when files were chosen. */
export function useClassImport({ onDone }: { onDone?: () => void } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.importClassResults(),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["class-results"] });
      if (!r) return;
      qc.setQueryData<ClassImport>(LAST_IMPORT, r);
      onDone?.();
    },
  });
}
