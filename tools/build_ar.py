#!/usr/bin/env python3
"""Build the Arabic pages (ar/index.html, ar/projects.html) from the English ones.

The English pages are the source. Each Arabic page is the English page with
lang="ar" dir="rtl", root-absolute asset paths, Arabic fonts, and every visible
string replaced. A string that is no longer found stops the build, so a change
to an English page cannot silently leave English text on the Arabic page.

    python3 tools/build_ar.py
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FONTS_AR = "family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Readex+Pro:wght@500;600;700&"

COMMON = [
    ('<html lang="en">', '<html lang="ar" dir="rtl">'),
    ('<a class="skip" href="#main">Skip to content</a>', '<a class="skip" href="#main">انتقل إلى المحتوى</a>'),
    ('<b class="who-name">Omar Barood</b> <span>TheSyrianDev</span>', '<b class="who-name">عمر بارود</b> <span>TheSyrianDev</span>'),
    ('<nav class="top-nav" aria-label="Site">', '<nav class="top-nav" aria-label="الموقع">'),
    ('<a class="wide" href="./#log">Log</a>', '<a class="wide" href="./#log">السجل</a>'),
    ('>Projects</a>', '>المشاريع</a>'),
    ('aria-label="Switch to light theme"', 'aria-label="التبديل إلى المظهر الفاتح"'),
    ('<span>Omar Barood, 2026</span>', '<span>عمر بارود، 2026</span>'),
    ('<nav aria-label="Footer">', '<nav aria-label="أسفل الصفحة">'),
    ('data-prefs-open>Preferences</button>', 'data-prefs-open>التفضيلات</button>'),
    ('Night sky: <a href="https://www.eso.org/public/images/eso0932a/">ESO/S. Brunier</a>',
     'سماء الليل: <a href="https://www.eso.org/public/images/eso0932a/">ESO/S. Brunier</a>'),
    ('Day sky: <a href="https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky">Poly Haven</a>, CC0.',
     'سماء النهار: <a href="https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky">Poly Haven</a>، CC0.'),
]

INDEX = [
    ('<span class="hud-tag">sky / live</span>', '<span class="hud-tag">السماء / مباشر</span>'),
    ('<title>Omar Barood, TheSyrianDev</title>', '<title>عمر بارود، TheSyrianDev</title>'),
    ('<link rel="canonical" href="https://thesyriandev.github.io/">', '<link rel="canonical" href="https://thesyriandev.github.io/ar/">'),
    ('content="Omar Barood (TheSyrianDev): student and developer. Builds local-first AI software in Rust: Last AI, LastHarness, LastEngine and Model-Downloader."',
     'content="عمر بارود (TheSyrianDev): طالب ومطوّر. يبني برامج ذكاء اصطناعي تعمل على جهازك أولاً، بلغة Rust: Last AI وLastHarness وLastEngine وModel-Downloader."'),
    ('<meta property="og:url" content="https://thesyriandev.github.io/">', '<meta property="og:url" content="https://thesyriandev.github.io/ar/">\n<meta property="og:locale" content="ar_SY">'),
    ('content="I build AI that runs on your machine. Student and developer; local-first AI software in Rust."',
     'content="أبني ذكاءً اصطناعياً يعمل على جهازك. طالب ومطوّر؛ برامج ذكاء اصطناعي محلية بلغة Rust."'),
    ('content="Omar Barood, TheSyrianDev: an ASCII monogram over a night sky."', 'content="عمر بارود، TheSyrianDev: شعار من حروف ASCII فوق سماء الليل."'),
    ('data-label="hello"', 'data-label="مرحباً"'),
    ('I build AI that runs on <span class="gold">your</span> machine.', 'أبني ذكاءً اصطناعياً يعمل على <span class="gold">جهازك</span>.'),
    ("I'm Omar, a 10th-grade student. Since October I've been writing <strong>Last AI</strong>: a studio, an engine and a downloader, all in Rust, all offline.",
     "أنا عمر، طالب في الصف العاشر. منذ تشرين الأول أكتب <strong>Last AI</strong>: استوديو ومحرّكاً وأداة تنزيل، كلها بلغة Rust، وكلها تعمل دون إنترنت."),
    ('>See Last AI<', '>تعرّف على Last AI<'),
    ('aria-label="The OMAR monogram."', 'aria-label="شعار OMAR."'),
    ('<b>Omar Barood</b> <span>TheSyrianDev</span>', '<b>عمر بارود</b> <span>TheSyrianDev</span>'),
    ('id="log">', 'id="log" data-label="السجل" data-rule="السجل">'),
    ('id="work">', 'id="work" data-label="العمل" data-rule="العمل">'),
    ('id="about">', 'id="about" data-label="عنّي" data-rule="عنّي">'),
    ('id="contact">', 'id="contact" data-label="تواصل" data-rule="تواصل">'),
    ('<h2>Eight weeks, in commits.</h2>', '<h2>ثمانية أسابيع من الإيداعات.</h2>'),
    ('Every square is a day of public commits on GitHub. Brighter means more commits.',
     'كل مربع يوم من الإيداعات العامة على GitHub. كلما كان أسطع، كانت الإيداعات أكثر.'),
    ('aria-label="Commits per day from 11 Oct to 5 Dec"', 'aria-label="الإيداعات كل يوم من 11 تشرين الأول إلى 5 كانون الأول"'),
    ('aria-hidden="true">Less <i class="k0">', 'aria-hidden="true">أقل <i class="k0">'),
    ('<i class="k4"></i> More</div>', '<i class="k4"></i> أكثر</div>'),
    ('497 commits <span>on 27 days, 11 Oct to 5 Dec</span>', '497 إيداعاً <span>في 27 يوماً، من 11 تشرين الأول إلى 5 كانون الأول</span>'),
    ('>10 Oct</time><p>First commit: a spec and a roadmap for the harness that became Last AI.</p>',
     '>10 تشرين الأول</time><p>أول إيداع: مواصفات وخطة عمل للأداة التي أصبحت Last AI.</p>'),
    ('>5 Nov</time><p>LastEngine starts, written from papers and specs, no borrowed code.</p>',
     '>5 تشرين الثاني</time><p>بداية LastEngine، مكتوب من الأوراق البحثية والمواصفات، دون شيفرة منقولة.</p>'),
    ('>11 Nov</time><p>Model-Downloader starts.</p>', '>11 تشرين الثاني</time><p>بداية Model-Downloader.</p>'),
    ('>12 Nov</time><p>LastEngine v0.1.0 beats llama.cpp on prefill for a 35B model on a 4 GB laptop GPU.</p>',
     '>12 تشرين الثاني</time><p>LastEngine v0.1.0 يتفوّق على llama.cpp في قراءة الطلب لنموذج 35B على بطاقة رسوميات حاسوب محمول بذاكرة 4 GB.</p>'),
    ('>13 Nov</time><p>Busiest day: 144 public commits, including the rename to Last AI across every repo.</p>',
     '>13 تشرين الثاني</time><p>أكثر الأيام عملاً: 144 إيداعاً عاماً، منها تغيير الاسم إلى Last AI في كل المستودعات.</p>'),
    ('>16 Nov</time><p>Last AI 0.1.0-alpha.3 ships for Linux, Windows and macOS.</p>',
     '>16 تشرين الثاني</time><p>صدور Last AI 0.1.0-alpha.3 لأنظمة Linux وWindows وmacOS.</p>'),
    ('>21 Nov</time><p>Binaries and folders renamed to <code>lai</code>.</p>', '>21 تشرين الثاني</time><p>تغيير اسم الملفات التنفيذية والمجلدات إلى <code>lai</code>.</p>'),
    ("<h2>What I'm building.</h2>", '<h2>ما الذي أبنيه.</h2>'),
    ('<p>One app, and three tools it needed that also work on their own.</p>', '<p>تطبيق واحد، وثلاث أدوات احتاجها وتعمل كلٌّ منها وحدها أيضاً.</p>'),
    ('<span class="state"><b>alpha</b> 0.1.0-alpha.3</span>', '<span class="state"><b>ألفا</b> <bdi dir="ltr">0.1.0-alpha.3</bdi></span>'),
    ('An AI studio for one computer. It finds models that fit your hardware, runs them, and gives your goals to departments: a lead that plans and checks, and workers that each do one step.',
     'استوديو ذكاء اصطناعي لحاسوب واحد. يجد النماذج التي تناسب جهازك، ويشغّلها، ويسلّم أهدافك إلى أقسام: قائد يخطّط ويتحقّق، وعمّال ينفّذ كلٌّ منهم خطوة واحدة.'),
    ('<span>Rust crates</span>', '<span>حزمة Rust</span>'),
    ('<span>lines</span>', '<span>سطر</span>'),
    ('<span>tests</span>', '<span>اختبار</span>'),
    ('<span>idle memory</span>', '<span>ذاكرة عند الخمول</span>'),
    ('<a href="/LastSoft/">Site</a><a href="/LastSoft/docs/lastai.html">Docs</a><a href="https://github.com/TheSyrianDev/LastAI">Source</a>',
     '<a href="/LastSoft/">الموقع</a><a href="/LastSoft/docs/lastai.html">التوثيق</a><a href="https://github.com/TheSyrianDev/LastAI">الشيفرة</a>'),
    ('alt="A lead ball handing step cards to four worker balls, each holding a tool."', 'alt="كرة قائدة تسلّم بطاقات الخطوات إلى أربع كرات عاملة، كلٌّ منها تحمل أداة."'),
    ('<figcaption>A department: the lead plans and checks, each worker takes one step.</figcaption>',
     '<figcaption>قسم واحد: القائد يخطّط ويتحقّق، وكل عامل يأخذ خطوة واحدة.</figcaption>'),
    ('<span class="state"><b>v0.1.0</b> · in development</span>', '<span class="state"><b>v0.1.0</b> · قيد التطوير</span>'),
    ('<p>An inference engine in Rust and CUDA for mixture-of-experts models on small GPUs.</p>',
     '<p>محرّك تشغيل نماذج بلغة Rust وCUDA، لنماذج مزيج الخبراء (MoE) على بطاقات الرسوميات الصغيرة.</p>'),
    ('<p class="stat"><b>817</b> vs 336 tok/s prefill against llama.cpp, RTX 3050 4 GB</p>',
     '<p class="stat"><b>817</b> مقابل 336 tok/s في قراءة الطلب أمام llama.cpp، على RTX 3050 4 GB</p>'),
    ('<span class="state"><b>alpha</b></span>', '<span class="state"><b>ألفا</b></span>'),
    ('<p>The agent harness on its own: departments of workers, against any OpenAI-compatible server.</p>',
     '<p>منصّة الوكلاء وحدها: أقسام من العمّال، مع أي خادم متوافق مع OpenAI.</p>'),
    ('<p class="stat"><b>18</b> crates, terminal and desktop app</p>', '<p class="stat"><b>18</b> حزمة، للطرفية وتطبيق سطح المكتب</p>'),
    ('<span class="state"><b>beta</b> · 0.4.0-rc.1</span>', '<span class="state"><b>بيتا</b> · <bdi dir="ltr">0.4.0-rc.1</bdi></span>'),
    ('<p>Resumable, verified downloads from Hugging Face and ModelScope. Never switches source behind your back.</p>',
     '<p>تنزيلات يمكن استئنافها ويُتحقَّق منها، من Hugging Face وModelScope. لا يغيّر المصدر دون علمك.</p>'),
    ('<p class="stat"><b>sha256</b> checked, <code>mdl</code></p>', '<p class="stat"><b>sha256</b> مُتحقَّق منه، <code>mdl</code></p>'),
    ("<p>I've been learning software for seven years, mostly by building things and reading other people's code.</p>",
     '<p>أتعلّم البرمجة منذ سبع سنوات، غالباً ببناء الأشياء وقراءة شيفرة الآخرين.</p>'),
    ("<p>The thread through all of it is AI: how models actually behave, where they fall over, and the plumbing that lets one run usefully on a normal machine instead of someone else's server.</p>",
     '<p>الخيط الذي يجمع ذلك كله هو الذكاء الاصطناعي: كيف تتصرّف النماذج فعلاً، وأين تتعثّر، والتمديدات التي تجعل نموذجاً يعمل بفائدة على جهاز عادي بدلاً من خادم شخص آخر.</p>'),
    ('<p>I also do technical support. That is where I learned the difference between a feature that exists and a person who can get through it, and it shows in what I build: defaults explained, failures named, nothing phoning home.</p>',
     '<p>أعمل أيضاً في الدعم الفني. هناك تعلّمت الفرق بين ميزة موجودة وشخص يستطيع استخدامها فعلاً، ويظهر ذلك في ما أبنيه: إعدادات افتراضية مشروحة، وأخطاء بأسماء واضحة، ولا شيء يتّصل بأي خادم من وراء ظهرك.</p>'),
    ('<h3>Speaks</h3>', '<h3>اللغات</h3>'),
    ('<li>Arabic</li><li>Turkish</li><li>English</li>', '<li>العربية</li><li>التركية</li><li>الإنجليزية</li>'),
    ('<h3>Works in</h3>', '<h3>أعمل في</h3>'),
    ('<li>Local models</li><li>Agents</li>', '<li>النماذج المحلية</li><li>الوكلاء</li>'),
    ('<h3>School</h3>', '<h3>الدراسة</h3>'),
    ('<p>Secondary school, 10th grade.</p>', '<p>المرحلة الثانوية، الصف العاشر.</p>'),
    ('<h2>Say hello.</h2>', '<h2>قل مرحباً.</h2>'),
    ('aria-label="Copy email address">copy</button>', 'aria-label="نسخ عنوان البريد" data-copied="نُسخ">نسخ</button>'),
    ('<p>Email is fastest. For a bug or an idea about a project, open an issue on its repository.</p>',
     '<p>البريد هو الأسرع. لخطأ أو فكرة عن مشروع، افتح مشكلة (issue) في مستودعه.</p>'),
    ('Jupiter: <a href="https://photojournal.jpl.nasa.gov/catalog/PIA07782">NASA/JPL/Space Science Institute</a>, public domain.',
     'المشتري: <a href="https://photojournal.jpl.nasa.gov/catalog/PIA07782">NASA/JPL/Space Science Institute</a>، ملكية عامة.'),
    ('Sun: <a href="https://www.solarsystemscope.com/textures/">Solar System Scope</a>', 'الشمس: <a href="https://www.solarsystemscope.com/textures/">Solar System Scope</a>'),
]

PROJECTS = [
    ('<title>Projects, Omar Barood</title>', '<title>المشاريع، عمر بارود</title>'),
    ('<link rel="canonical" href="https://thesyriandev.github.io/projects.html">', '<link rel="canonical" href="https://thesyriandev.github.io/ar/projects.html">'),
    ('content="Projects by Omar Barood (TheSyrianDev): Last AI, the offline Rust app, and the tools it needed, LastHarness, LastEngine and Model-Downloader. Open source."',
     'content="مشاريع عمر بارود (TheSyrianDev): Last AI، التطبيق الذي يعمل دون إنترنت بلغة Rust، والأدوات التي احتاجها: LastHarness وLastEngine وModel-Downloader. مفتوحة المصدر."'),
    ('<meta property="og:url" content="https://thesyriandev.github.io/projects.html">', '<meta property="og:url" content="https://thesyriandev.github.io/ar/projects.html">\n<meta property="og:locale" content="ar_SY">'),
    ('content="Projects, Omar Barood"', 'content="المشاريع، عمر بارود"'),
    ('content="One app, and the tools it needed. Rust, offline, open source."', 'content="تطبيق واحد، والأدوات التي احتاجها. Rust، دون إنترنت، مفتوحة المصدر."'),
    ('content="Omar Barood, TheSyrianDev: an ASCII monogram over a night sky."', 'content="عمر بارود، TheSyrianDev: شعار من حروف ASCII فوق سماء الليل."'),
    ('data-label="projects"', 'data-label="المشاريع"'),
    ('id="all" data-label="work"', 'id="all" data-label="العمل" data-rule="العمل"'),
    ('id="combos" data-label="combos"', 'id="combos" data-label="معاً" data-rule="معاً"'),
    ('id="how">', 'id="how" data-label="طريقتي" data-rule="طريقتي">'),
    ('One app, and the tools it needed.</h1>', 'تطبيق واحد، والأدوات التي احتاجها.</h1>'),
    ('Everything here is written in Rust, runs offline, and is open on GitHub. Each part works without the others.',
     'كل ما هنا مكتوب بلغة Rust، ويعمل دون إنترنت، ومفتوح على GitHub. وكل جزء يعمل دون الأجزاء الأخرى.'),
    ('aria-label="The OMAR monogram."', 'aria-label="شعار OMAR."'),
    ('<b>Omar Barood</b> <span>TheSyrianDev</span></p>', '<b>عمر بارود</b> <span>TheSyrianDev</span></p>'),
    ('<b>alpha</b> 0.1.0-alpha.3', '<b>ألفا</b> <bdi dir="ltr">0.1.0-alpha.3</bdi>'),
    ('<b>v0.1.0</b> · in development', '<b>v0.1.0</b> · قيد التطوير'),
    ('<span class="state"><b>alpha</b></span>', '<span class="state"><b>ألفا</b></span>'),
    ('<b>beta</b> · 0.4.0-rc.1', '<b>بيتا</b> · <bdi dir="ltr">0.4.0-rc.1</bdi>'),
    ('An AI studio for one computer: a desktop app, a terminal client and a browser page, all talking to one local core.',
     'استوديو ذكاء اصطناعي لحاسوب واحد: تطبيق سطح مكتب، وواجهة طرفية، وصفحة في المتصفح، كلها تتحدث إلى نواة محلية واحدة.'),
    ('Finds models on Hugging Face sorted by how well they fit this machine, downloads them and registers them with llama-swap.',
     'يجد النماذج على Hugging Face مرتبة حسب ملاءمتها لهذا الجهاز، وينزّلها ويسجّلها في llama-swap.'),
    ('Departments are Markdown files: a lead that plans and checks, and up to 16 workers at once. Every edit is versioned and can be rolled back.',
     'الأقسام ملفات Markdown: قائد يخطط ويراجع، وحتى 16 عاملاً في وقت واحد. كل تعديل له نسخة ويمكن التراجع عنه.'),
    ('Memory is Markdown pages on disk. Habits only become rules after you approve them.',
     'الذاكرة صفحات Markdown على القرص. والعادات لا تصبح قواعد إلا بعد موافقتك.'),
    ('Reads are free, writes ask once a session, anything risky always asks. Sensitive notes never leave for a cloud model.',
     'القراءة متاحة دائماً، والكتابة تطلب الإذن مرة في كل جلسة، وكل ما فيه خطر يطلب الإذن دائماً. والملاحظات الحساسة لا تُرسل أبداً إلى نموذج سحابي.'),
    ('<a href="/LastSoft/">Site</a><a href="/LastSoft/docs/lastai.html">Docs</a><a href="https://github.com/TheSyrianDev/LastAI">Source</a>',
     '<a href="/LastSoft/">الموقع</a><a href="/LastSoft/docs/lastai.html">التوثيق</a><a href="https://github.com/TheSyrianDev/LastAI">المصدر</a>'),
    ('An LLM inference engine in Rust with CUDA kernels, aimed at mixture-of-experts models on small GPUs.',
     'محرّك تشغيل نماذج لغوية بلغة Rust مع نوى CUDA، مخصص لنماذج خليط الخبراء (MoE) على بطاقات الرسوميات الصغيرة.'),
    ('Shared weights stay in VRAM. Experts come from host memory through a slot cache on the GPU.',
     'الأوزان المشتركة تبقى في ذاكرة البطاقة. والخبراء يأتون من ذاكرة الجهاز عبر ذاكرة تخزين مؤقت على البطاقة.'),
    ('Clean-room: ideas only from papers, READMEs and specs, and every module names its source.',
     'كتابة نظيفة من الصفر: الأفكار من الأوراق البحثية وملفات README والمواصفات فقط، وكل وحدة تذكر مصدرها.'),
    ('Every technique is benchmarked. If it does not win, it is dropped.',
     'كل تقنية تُقاس. إن لم تتفوّق، تُحذف.'),
    ('Matched run on an RTX 3050 laptop with 4 GB: 817 vs 336 tok/s prefill and 31.7 vs 27.4 decode against llama.cpp, on a 35B-A3B model. Dense models are still slower than llama.cpp.',
     'في تشغيل متطابق على حاسوب محمول ببطاقة RTX 3050 بذاكرة 4 GB: معالجة المدخلات 817 مقابل 336 tok/s، والتوليد 31.7 مقابل 27.4، أمام llama.cpp، على نموذج 35B-A3B. النماذج الكثيفة ما زالت أبطأ من llama.cpp.'),
    ('<a href="/LastSoft/docs/engine.html">Docs</a><a href="https://github.com/TheSyrianDev/LastEngine">Source</a>',
     '<a href="/LastSoft/docs/engine.html">التوثيق</a><a href="https://github.com/TheSyrianDev/LastEngine">المصدر</a>'),
    ('The harness from Last AI on its own, with its own terminal and desktop app. It works against any OpenAI-compatible server.',
     'منظومة الوكلاء من Last AI وحدها، بواجهتها الطرفية وتطبيقها المكتبي. تعمل مع أي خادم متوافق مع OpenAI.'),
    ('Hand a goal to a department with <code>lh team run</code>.', 'سلّم هدفاً إلى قسم عبر <code>lh team run</code>.'),
    ('Agents only touch folders you trust with <code>lh trust</code>. MCP servers do nothing until you approve them.',
     'الوكلاء لا يلمسون إلا المجلدات التي تثق بها عبر <code>lh trust</code>. وخوادم MCP لا تفعل شيئاً حتى توافق عليها.'),
    ('A browser page pairs with a PIN, so a phone can reach it on the same network.',
     'صفحة في المتصفح تقترن برمز PIN، فيصل إليها الهاتف على الشبكة نفسها.'),
    ('<a href="/LastSoft/docs/harness.html">Docs</a><a href="https://github.com/TheSyrianDev/LastHarness">Source</a>',
     '<a href="/LastSoft/docs/harness.html">التوثيق</a><a href="https://github.com/TheSyrianDev/LastHarness">المصدر</a>'),
    ('A downloader for models and datasets from Hugging Face and ModelScope, and over BitTorrent if you opt in.',
     'أداة تنزيل للنماذج ومجموعات البيانات من Hugging Face وModelScope، وعبر BitTorrent إن اخترت ذلك.'),
    ('Transfers resume, and every file is checked against its sha256.', 'التنزيلات تستأنف من حيث توقفت، وكل ملف يُفحص مقابل sha256 الخاص به.'),
    ('It never falls back to another source without telling you.', 'لا تنتقل أبداً إلى مصدر آخر دون أن تخبرك.'),
    ('A queue and a small daemon for downloads that outlive the terminal.', 'طابور وخدمة صغيرة في الخلفية لتنزيلات تستمر بعد إغلاق الطرفية.'),
    ('<a href="/LastSoft/docs/model-downloader.html">Docs</a><a href="https://github.com/TheSyrianDev/Last-Model-Downloader">Source</a>',
     '<a href="/LastSoft/docs/model-downloader.html">التوثيق</a><a href="https://github.com/TheSyrianDev/Last-Model-Downloader">المصدر</a>'),
    ('<h2>Combos.</h2><p>The parts are built to be used alone, but they click together.</p>',
     '<h2>معاً.</h2><p>كل جزء مبني ليعمل وحده، لكنها تتكامل معاً.</p>'),
    ('&mdash; a studio that runs on your own engine, no cloud in the middle.', '&mdash; استوديو يعمل على محرّكك الخاص، بلا سحابة في المنتصف.'),
    ('<b>LastHarness</b> + any OpenAI server &mdash; the same departments, pointed at whatever you already run.',
     '<b>LastHarness</b> + أي خادم OpenAI &mdash; الأقسام نفسها، موجّهة إلى ما تشغّله أصلاً.'),
    ('&mdash; pick what fits your machine, download it, run it, all in one place.', '&mdash; اختر ما يناسب جهازك، نزّله، شغّله، كله في مكان واحد.'),
    ('<h2>How I build.</h2>', '<h2>كيف أبني.</h2>'),
    ('<h3>Nothing rented.</h3><p>No account, no server of mine in the middle. If you turn the network off, it still works.</p>',
     '<h3>لا شيء مستأجَر.</h3><p>لا حساب، ولا خادم لي في المنتصف. إن أطفأت الشبكة، يبقى يعمل.</p>'),
    ('<h3>Readable and portable.</h3><p>Settings in TOML, notes and departments in Markdown. You can open, copy and fix all of it yourself.</p>',
     '<h3>مقروء وقابل للنقل.</h3><p>الإعدادات بصيغة TOML، والملاحظات والأقسام بصيغة Markdown. يمكنك فتحها ونسخها وإصلاحها كلها بنفسك.</p>'),
    ('<h3>Honest about the state.</h3><p>Version numbers mean what they say. What is not built yet is written down, next to what is.</p>',
     '<h3>صادق في وصف الحالة.</h3><p>أرقام الإصدارات تعني ما تقوله. وما لم يُبنَ بعد مكتوب، بجانب ما بُني.</p>'),
]

PAGES = {"index.html": (INDEX, "/"), "projects.html": (PROJECTS, "/projects.html")}


def localize(src, pairs, en_url):
    s, n = re.subn(r'<a class="lang-btn" href="/ar/[^"]*" hreflang="ar" lang="ar" data-lang-switch="ar" aria-label="العربية">ع</a>',
                     f'<a class="lang-btn" href="{en_url}" hreflang="en" lang="en" data-lang-switch="en" aria-label="English">EN</a>', src)
    if n != 1: sys.exit("build_ar: lang-btn not found")
    for a, b in COMMON + pairs:
        b = b.replace("{en}", en_url)
        n = s.count(a)
        if not n:
            sys.exit(f"build_ar: not found: {a[:90]!r}")
        s = s.replace(a, b)
    # heat cells: "11 Oct: 34 commits" -> Arabic (heatmap.js redraws them live anyway)
    months = {"Oct": "تشرين الأول", "Nov": "تشرين الثاني", "Dec": "كانون الأول"}
    def cell(m):
        d, mon, n = m.group(1), months[m.group(2)], int(m.group(3))
        word = "إيداع" if n == 1 else "إيداعان" if n == 2 else "إيداعات" if 3 <= n <= 10 else "إيداعاً"
        return f"{d} {mon}: {n} {word}"
    s = re.sub(r"(\d+) (Oct|Nov|Dec): (\d+) commits?", cell, s)
    s = re.sub(r'(<span style="grid-column:[^"]+">)(Oct|Nov|Dec)(</span>)', lambda m: m.group(1) + months[m.group(2)] + m.group(3), s)
    # pages live in /ar/: assets, styles and scripts from the site root
    s = re.sub(r'(src|href)="(assets/|style\.css|[a-z]+\.js")', lambda m: f'{m.group(1)}="/{m.group(2)}', s)
    s = s.replace("family=Bricolage+Grotesque", FONTS_AR + "family=Bricolage+Grotesque", 1)
    left = re.findall(r">([^<>]*\b(?:the|and|of|to|is|for)\b[^<>]*)<", s)
    left = [t for t in left if not t.strip().startswith(("{", "(", "/*"))]
    if left:
        print("build_ar: English text may be left:", *left[:8], sep="\n  ", file=sys.stderr)
    return s


def main():
    (ROOT / "ar").mkdir(exist_ok=True)
    for name, (pairs, en_url) in PAGES.items():
        out = localize((ROOT / name).read_text(encoding="utf-8"), pairs, en_url)
        (ROOT / "ar" / name).write_text(out, encoding="utf-8")
        print("wrote", "ar/" + name)


if __name__ == "__main__":
    main()
