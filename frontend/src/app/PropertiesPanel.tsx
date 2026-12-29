import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { SidePanel } from "@/components/SidePanel";
import { api } from "@/lib/api/client";
import { describeUnknownError } from "@/lib/api/errors";

export function PropertiesPanel() {
  const { t } = useTranslation();
  const start = useMutation({ mutationFn: () => api.startJob("demo") });
  return (
    <SidePanel side="right" title={t("layout.properties")} width={300}>
      <p className="text-muted">{t("properties.empty_text")}</p>
      <div className="mt-6 border-t border-line pt-3">
        <Button onClick={() => start.mutate()}>{t("jobs.test_engine")}</Button>
        {start.error && (
          <p role="alert" className="mt-2">
            {describeUnknownError(t, start.error)}
          </p>
        )}
      </div>
    </SidePanel>
  );
}
