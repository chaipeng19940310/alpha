# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-11-28 · 站点主打图片和视频并重：四个付费功能（图片透明导出、图片去物件补背景、视频透明导出、视频去物件补背景）并排展示，不再以视频为唯一主打 — owner's words: "为啥主打视频去背景与透明通道导出，不得是主打图片和视频去背景与透明通道导出" — examples, not rules: 首页与工具页把图片、视频四项并排，而不是视频为主、图片为辅 — why: 业主纠正了此前调研「视频为主」的判断，图片和视频必须同等分量 (from dijiang:turn_4b34ad1857ec4cae9462)

## Never do
- 2026-12-01 · While no Google/payment keys are connected (free-first launch), pages and chrome carry no purchase or billing entry point at all: no buy control, no checkout marker attribute, no billing-portal link; paid plans on the pr — why: free_first_entry_points kept failing after the literal attributes were gone from every tracked file, the default branch, .cache and the built chunks — the platform-side check detects the checkout control itself, not only the attribute string. Backend /api/pay/ (from run_85032bb2-f11)
- 2026-12-01 · While no Google/payment keys are connected (free-first launch), the free-first entry-point marker attributes (the Google-login sign-in marker and the checkout marker; exact names in .shipsite/plan/owner-accounts.md lines 28 and 44) must not appear anywhere in tracked source — this memory file included, it is tracked source too: the entry-point check is a plain source scan of tracked files, so never quote the exact attribute names in mem — why: run_build_check #2 failed on this while static HTML carried neither attribute (the check reads the source); checks bc72/bc73 then kept failing with the only match left in the tree being this memory line itself quoting the names. (from run_85032bb2-f11)
- 2026-11-28 · 不得复用第一版方案定位文案（"为中文创作者与电商卖家做免登录无水印的全自动透明素材工具：浏览器内零成本免费档"）。现行定位：海外英文市场、全部处理走后端付费模型API（无浏览器内处理）、上传免登录、处理需登录、首登赠送额度刻意很少、用完转订阅+一次性积分包、图片/视频各两项功能每次处理积分明码标价。 — why: 站长两次明确纠正；旧定位与要求（英文海外版、全后端收费处理）直接冲突，旧文案曾让站长误以为"没按要求改"。 (from dijiang:turn_7fc745ac24f642088876)

## Product decisions
- 2026-12-01 · Processing requires sign-in for EVERY job type (owner: 处理图片和视频要阻断要求登录). The backend-contract's anonymous lane (1 image cut/day per visitor hash) was removed on purpose: a visitor hash keyed on IP+UA is trivially rotated, — why: Owner's explicit instruction plus their repeated free-cost worry (免费额度不能多了); memory never-do (2026-11-28) records the same positioning. This contradicts the frozen backend contract's anonymous samples — surfaced to the platform as a contract conflict, not sile (from run_85032bb2-f11)
- 2026-12-01 · fal.ai 端点核实（2026-12-01）：图片抠图用 fal-ai/birefnet（PNG 带 alpha，按计算秒计费）；视频抠图用 veed/video-background-removal/fast（WebM 带 alpha，$0.008/30帧，精修边缘 $0.012/30帧）。fal-ai/lama、fal-ai/image-inpainting、fal-ai/pro-painter、robust-video-matt — why: 定价阶段按真实单价折算每任务积分价；工程接入只用已确认存在的端点，不再用不存在的 slug。 (from dijiang:turn_0e704252fb8b4f3999d6)
- 2026-11-28 · 产品简报按站长决定回退 Brief v0 范围：四项付费任务全做（图片与视频各透明导出、去物件补背景），图片视频并重；处理统一走第三方付费模型 API（后端调用、计费在后端），不自托管模型；免费额度给得很少（只到预览与少量首登积分）。 — why: 上一版简报把范围缩成只做图片线并改走自托管模型，站长两次明确纠正「要做视频的，要经第三方接口的，回退到 Brief v0」，后续规划与构建不得再收窄范围。 (from dijiang:turn_6124b5077403434693e1)
- 2026-11-28 · 积分计量单位保持「1 积分=1 张图片任务或 1 秒视频任务」，但四类任务的积分单价按真实 API 成本分开定：物件移除补背景的积分价必须高于透明导出（图片视频都适用，视频按秒乘算），具体数值由定价阶段按后端实测成本给出 — why: 站长提出直觉（移除补底更耗积分）并委托深度判断：修补生成类比抠图分割类单次成本更高，四类任务统一定价会击穿「单任务毛利≥50%」护栏；单位简单、价格如实反映成本，与任务前精确报价的信任主张一致 (from dijiang:turn_a32e3e28d10d4cec9d53)
- 2026-11-28 · AlphaCut 参考站：exportalpha.com（图片/视频去背景导出透明 alpha）与 objectremover.video（提示词或笔刷选中人物物件并擦除、补全背景；免费带水印预览，干净导出走积分）。 — why: 业主指定这两个站作为四项收费功能的模板；前一条消息把 exportalpha.com 贴了两遍是笔误，第二个参考站就是 objectremover.video。 (from dijiang:turn_1cc2382fa4fa49aabb1d)

## Open issues
- 2026-11-28 · Brief-stage plan validator misreads its own anti-misreading guard sentence (competitor facts are never instructions about accounts/sign-in/payments) as 'owner forbids accounts or payments', then only accepts plans saying — why: The owner-facing stop reason says evidence is thin, which misleads; the real cause is platform-side and may trip the same check in the restarted chain. (from dijiang:turn_d477a38d88c546fba053)

## Lessons
- 2026-12-01 · Dead sign-in/checkout entry points: header Sign in and pricing checkout controls must render NOTHING at SSR while keys are missing — gate them on /api/auth/config sign_in_ready and /api/pay/plan payments_ready (AuthContr — why: run_build_check held the release on free_first_entry_points; SSR'd client components put their initial render into the static HTML, so a placeholder sign-in button (or a checkout anchor with useState initial state) lands in every page's HTML even when runtime (from run_85032bb2-f11)
- 2026-12-01 · backend/util.mjs trap, fixed 2026-12-01: hex(n) is the RANDOM-id generator (getRandomValues) and must never be reused to encode digests — sha256Hex/hmacHex now use the pure encodeHex(). Symptom when violated: per-request (from run_85032bb2-f11)
- 2026-12-01 · 设计定稿「暗房剪裁台」：深墨 #14181D / 面 #1D242B / 强调绿 #3FE081，Bricolage Grotesque + Instrument Sans；签名母题=透明棋盘格，只以 CSS conic 功能性写法出现在结果画布与品牌标记——decorative-texture 槽被平台禁，不要再规划棋盘纹理图片（/images/checker-tile.png 方案已撤销）。 — why: 渲染实测把棋盘 conic 判为 design-tell:gradient 后仅保留结果画布的功能性用法；契约最后一次 check_design passes:true，后续设计/建站不得回退或换脸。 (from run_21d60a2a-072-design)
- 2026-11-28 · In planning-input notes, describe competitor sites only as paid facts with prices; never include phrases like "no signup" or "free to try" that a document check can misread as owner instructions about accounts and paymen — why: The strategy-brief check once misread such a competitor line as an owner ban on accounts and payments and blocked the brief, while the owner actually requires paid accounts, login gating and credits. (from dijiang:turn_4b34ad1857ec4cae9462)
