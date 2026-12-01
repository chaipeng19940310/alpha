import type { ReactElement } from "react";

import type { PageContent } from "../../lib/content";
import { LegalDoc } from "../site/LegalDoc";

export default function RefundsPage({ content }: { content: PageContent }): ReactElement {
  return <LegalDoc content={content} current="/refunds/" />;
}
