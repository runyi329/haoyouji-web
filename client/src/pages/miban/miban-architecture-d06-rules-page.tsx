import { Link } from "wouter";
import { ChevronLeft } from "lucide-react";
import { MibanD06RuleCenter } from "./miban-architecture-d06-panel";
export default function MibanD06RulesPage() {
  return <main className="mx-auto w-full max-w-[480px] space-y-4 p-4"><Link href="/p/proj_hzxm2t" className="inline-flex min-h-11 items-center gap-2 text-sm text-gray-600"><ChevronLeft size={18} />返回米伴商城</Link><MibanD06RuleCenter /></main>;
}
