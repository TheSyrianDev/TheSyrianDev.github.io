#!/usr/bin/env python3
"""Build the Arabic page (ar/index.html) from the English one. ar/projects.html is a hand-written redirect.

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
    ('<link rel="canonical" href="https://omarbarood.is-a.dev/">', '<link rel="canonical" href="https://omarbarood.is-a.dev/ar/">'),
    ('content="Omar Barood (TheSyrianDev): student and developer. Builds local-first AI software in Rust: Last AI, LastHarness, LastEngine and Model-Downloader."',
     'content="عمر بارود (TheSyrianDev): طالب ومطوّر. يبني برامج ذكاء اصطناعي تعمل على جهازك أولاً، بلغة Rust: Last AI وLastHarness وLastEngine وModel-Downloader."'),
    ('<meta property="og:url" content="https://omarbarood.is-a.dev/">', '<meta property="og:url" content="https://omarbarood.is-a.dev/ar/">\n<meta property="og:locale" content="ar_SY">'),
    ('content="I build AI that runs on your machine. Student and developer; local-first AI software in Rust."',
     'content="أبني ذكاءً اصطناعياً يعمل على جهازك. طالب ومطوّر؛ برامج ذكاء اصطناعي محلية بلغة Rust."'),
    ('content="The home page: I build AI that runs on your machine, next to the gold OMAR monogram, over a night sky."',
     'content="الصفحة الرئيسية: أبني ذكاءً اصطناعياً يعمل على جهازك، بجانب شعار OMAR الذهبي، فوق سماء الليل."'),
    ('content="https://omarbarood.is-a.dev/assets/og.jpg"', 'content="https://omarbarood.is-a.dev/assets/og-ar.jpg"'),
    ('data-label="hello"', 'data-label="مرحباً"'),
    ('I build AI that runs on <span class="gold">your</span> machine.', 'أبني ذكاءً اصطناعياً يعمل على <span class="gold">جهازك</span>.'),
    ("I'm Omar, a 10th-grade student. Since October I've been writing <strong>Last AI</strong>: a studio, an engine and a downloader, all in Rust, all offline.",
     "أنا عمر، طالب في الصف العاشر. أعمل منذ تشرين الأول على <strong>Last AI</strong>: استوديو ومحرّك وأداة تنزيل، مكتوبة كلها بلغة Rust وتعمل كلها دون إنترنت."),
    ('>See Last AI<', '>تعرّف على Last AI<'),
    ('aria-label="The OMAR monogram."', 'aria-label="شعار OMAR."'),
    ('<b>Omar Barood</b> <span>TheSyrianDev</span>', '<b>عمر بارود</b> <span>TheSyrianDev</span>'),
    ('id="log">', 'id="log" data-label="السجل" data-rule="السجل">'),
    ('id="work">', 'id="work" data-label="العمل" data-rule="العمل">'),
    ('id="about">', 'id="about" data-label="عنّي" data-rule="عنّي">'),
    ('id="contact">', 'id="contact" data-label="تواصل" data-rule="تواصل">'),
    ('<h2>Eight weeks, in commits.</h2>', '<h2>ثمانية أسابيع من العمل.</h2>'),
    ('Every square is a day of public commits on GitHub. Brighter means more commits.',
     'كل مربع يمثّل يوماً من الإيداعات العامة على GitHub، وكلما زاد لمعانه زاد عددها.'),
    ('aria-label="Commits per day from 11 Oct to 5 Dec"', 'aria-label="الإيداعات كل يوم من 11 تشرين الأول إلى 5 كانون الأول"'),
    ('aria-hidden="true">Less <i class="k0">', 'aria-hidden="true">أقل <i class="k0">'),
    ('<i class="k4"></i> More</div>', '<i class="k4"></i> أكثر</div>'),
    ('497 commits <span>on 27 days, 11 Oct to 5 Dec</span>', '497 إيداعاً <span>في 27 يوماً، من 11 تشرين الأول إلى 5 كانون الأول</span>'),
    ('>10 Oct</time><p>First commit: a spec and a roadmap for the harness that became Last AI.</p>',
     '>10 تشرين الأول</time><p>أول إيداع: مواصفات وخطة للأداة التي صارت لاحقاً Last AI.</p>'),
    ('>5 Nov</time><p>LastEngine starts, written from papers and specs, no borrowed code.</p>',
     '>5 تشرين الثاني</time><p>بدأتُ LastEngine، معتمداً على الأوراق البحثية والمواصفات وحدها، دون نسخ شيفرة من أحد.</p>'),
    ('>11 Nov</time><p>Model-Downloader starts.</p>', '>11 تشرين الثاني</time><p>بدأتُ Model-Downloader.</p>'),
    ('>12 Nov</time><p>LastEngine v0.1.0 beats llama.cpp on prefill for a 35B model on a 4 GB laptop GPU.</p>',
     '>12 تشرين الثاني</time><p>LastEngine v0.1.0 يسبق llama.cpp في معالجة المدخلات، بنموذج 35B على بطاقة رسوميات بذاكرة 4 غيغابايت في حاسوب محمول.</p>'),
    ('>13 Nov</time><p>Busiest day: 144 public commits, including the rename to Last AI across every repo.</p>',
     '>13 تشرين الثاني</time><p>أكثر الأيام ازدحاماً: 144 إيداعاً عاماً، منها تغيير الاسم إلى Last AI في كل المستودعات.</p>'),
    ('>16 Nov</time><p>Last AI 0.1.0-alpha.3 ships for Linux, Windows and macOS.</p>',
     '>16 تشرين الثاني</time><p>إصدار Last AI 0.1.0-alpha.3 لأنظمة Linux وWindows وmacOS.</p>'),
    ('>21 Nov</time><p>Binaries and folders renamed to <code>lai</code>.</p>', '>21 تشرين الثاني</time><p>إعادة تسمية الملفات التنفيذية والمجلدات إلى <code>lai</code>.</p>'),
    ("<h2>What I'm building.</h2>", '<h2>ما أعمل عليه الآن.</h2>'),
    ('<p>One app, and three tools it needed that also work on their own.</p>', '<p>تطبيق واحد، وثلاث أدوات احتاجها في الطريق، وكلٌّ منها يعمل وحده أيضاً.</p>'),
    ('<span class="state"><b>alpha</b> 0.1.0-alpha.3</span>', '<span class="state"><b>ألفا</b> <bdi dir="ltr">0.1.0-alpha.3</bdi></span>'),
    ('An AI studio for one computer. It finds models that fit your hardware, runs them, and gives your goals to departments: a lead that plans and checks, and workers that each do one step.',
     'استوديو ذكاء اصطناعي يعمل على حاسوبك. يختار النماذج التي يتحمّلها جهازك ويشغّلها، ثم يوزّع أهدافك على أقسام: في كل قسم قائد يخطّط ويراجع، وعمّال يتولّى كلٌّ منهم خطوة.'),
    ('<span>Rust crates</span>', '<span>حزمة Rust</span>'),
    ('<span>lines</span>', '<span>سطر</span>'),
    ('<span>tests</span>', '<span>اختبار</span>'),
    ('<span>idle memory</span>', '<span>ذاكرة عند الخمول</span>'),
    ('<a href="/LastSoft/">Site</a><a href="/LastSoft/docs/lastai.html">Docs</a><a href="https://github.com/TheSyrianDev/LastAI">Source</a>',
     '<a href="/LastSoft/">الموقع</a><a href="/LastSoft/docs/lastai.html">التوثيق</a><a href="https://github.com/TheSyrianDev/LastAI">المصدر</a>'),
    ('alt="A lead ball handing step cards to four worker balls, each holding a tool."', 'alt="كرة قائدة تسلّم بطاقات الخطوات إلى أربع كرات عاملة، كلٌّ منها تحمل أداة."'),
    ('<figcaption>A department: the lead plans and checks, each worker takes one step.</figcaption>',
     '<figcaption>قسم واحد: القائد يخطّط ويراجع، وكل عامل يتولّى خطوة.</figcaption>'),
    ('<span class="state"><b>v0.1.0</b> · in development</span>', '<span class="state"><b>v0.1.0</b> · قيد التطوير</span>'),
    ('<p>An inference engine in Rust and CUDA for mixture-of-experts models on small GPUs.</p>',
     '<p>محرّك لتشغيل نماذج مزيج الخبراء (MoE) على بطاقات الرسوميات الصغيرة، مكتوب بلغة Rust وCUDA.</p>'),
    ('<p class="stat"><b>817</b> vs 336 tok/s prefill against llama.cpp, RTX 3050 4 GB</p>',
     '<p class="stat"><b>817</b> مقابل 336 tok/s لـ llama.cpp في معالجة المدخلات، على RTX 3050 4 GB</p>'),
    ('<span class="state"><b>alpha</b></span>', '<span class="state"><b>ألفا</b></span>'),
    ('<p>The agent harness on its own: departments of workers, against any OpenAI-compatible server.</p>',
     '<p>نظام الوكلاء منفصلاً: أقسام من العمّال تعمل مع أي خادم متوافق مع OpenAI.</p>'),
    ('<p class="stat"><b>18</b> crates, terminal and desktop app</p>', '<p class="stat"><b>18</b> حزمة، بواجهة طرفية وتطبيق لسطح المكتب</p>'),
    ('<span class="state"><b>beta</b> · 0.4.0-rc.1</span>', '<span class="state"><b>بيتا</b> · <bdi dir="ltr">0.4.0-rc.1</bdi></span>'),
    ('<p>Resumable, verified downloads from Hugging Face and ModelScope. Never switches source behind your back.</p>',
     '<p>تنزيلات من Hugging Face وModelScope تُستأنف إن انقطعت، ويُتحقَّق من سلامتها. ولا يبدّل المصدر من وراء ظهرك.</p>'),
    ('<p class="stat"><b>sha256</b> checked, <code>mdl</code></p>', '<p class="stat"><b>sha256</b> لكل ملف، <code>mdl</code></p>'),
    ("<p>I've been learning software for seven years, mostly by building things and reading other people's code.</p>",
     '<p>أتعلّم البرمجة منذ سبع سنوات، وأكثر ما تعلّمته جاء من بناء الأشياء بنفسي وقراءة شيفرة غيري.</p>'),
    ("<p>The thread through all of it is AI: how models actually behave, where they fall over, and the plumbing that lets one run usefully on a normal machine instead of someone else's server.</p>",
     '<p>وما يجمع ذلك كله هو الذكاء الاصطناعي: كيف تتصرّف النماذج في الواقع، وأين تخطئ، وكل ما يلزم لتشغيل نموذج تشغيلاً مفيداً على جهاز عادي، بدل خادم يملكه غيرك.</p>'),
    ('<p>I also do technical support. That is where I learned the difference between a feature that exists and a person who can get through it, and it shows in what I build: defaults explained, failures named, nothing phoning home.</p>',
     '<p>وأعمل أيضاً في الدعم الفني، وهناك تعلّمت أن وجود الميزة شيء، وقدرة الناس على استخدامها شيء آخر. لذلك تجد في ما أبنيه إعدادات افتراضية مشروحة، ورسائل خطأ واضحة، ولا شيء يتّصل بخادم دون علمك.</p>'),
    ('<h3>Speaks</h3>', '<h3>اللغات</h3>'),
    ('<li>Arabic</li><li>Turkish</li><li>English</li>', '<li>العربية</li><li>التركية</li><li>الإنجليزية</li>'),
    ('<h3>Works in</h3>', '<h3>أعمل بـ</h3>'),
    ('<li>Local models</li><li>Agents</li>', '<li>النماذج المحلية</li><li>الوكلاء</li>'),
    ('<h3>School</h3>', '<h3>الدراسة</h3>'),
    ('<p>Secondary school, 10th grade.</p>', '<p>المرحلة الثانوية، الصف العاشر.</p>'),
    ('<h2>Say hello.</h2>', '<h2>راسلني.</h2>'),
    ('aria-label="Copy email address">copy</button>', 'aria-label="نسخ عنوان البريد" data-copied="نُسخ">نسخ</button>'),
    ('<p>Email is fastest. For a bug or an idea about a project, open an issue on its repository.</p>',
     '<p>البريد أسرع طريقة. وإن وجدت خطأً أو خطرت لك فكرة عن مشروع، فافتح issue في مستودعه.</p>'),
    ('Jupiter: <a href="https://photojournal.jpl.nasa.gov/catalog/PIA07782">NASA/JPL/Space Science Institute</a>, public domain.',
     'المشتري: <a href="https://photojournal.jpl.nasa.gov/catalog/PIA07782">NASA/JPL/Space Science Institute</a>، ملكية عامة.'),
    ('Sun: <a href="https://www.solarsystemscope.com/textures/">Solar System Scope</a>', 'الشمس: <a href="https://www.solarsystemscope.com/textures/">Solar System Scope</a>'),
    ('<a href="/LastSoft/docs/engine.html">Docs</a><a href="https://github.com/TheSyrianDev/LastEngine">Source</a>',
     '<a href="/LastSoft/docs/engine.html">التوثيق</a><a href="https://github.com/TheSyrianDev/LastEngine">المصدر</a>'),
    ('<a href="/LastSoft/docs/harness.html">Docs</a><a href="https://github.com/TheSyrianDev/LastHarness">Source</a>',
     '<a href="/LastSoft/docs/harness.html">التوثيق</a><a href="https://github.com/TheSyrianDev/LastHarness">المصدر</a>'),
    ('<a href="/LastSoft/docs/model-downloader.html">Docs</a><a href="https://github.com/TheSyrianDev/Last-Model-Downloader">Source</a>',
     '<a href="/LastSoft/docs/model-downloader.html">التوثيق</a><a href="https://github.com/TheSyrianDev/Last-Model-Downloader">المصدر</a>'),
    ('<h3>Nothing rented.</h3><p>No account, no server of mine in the middle. If you turn the network off, it still works.</p>',
     '<h3>لا شيء بالإيجار.</h3><p>لا حساب ولا خادم لي بينك وبين البرنامج. افصل الإنترنت، وسيبقى يعمل.</p>'),
    ('<h3>Readable and portable.</h3><p>Settings in TOML, notes and departments in Markdown. You can open, copy and fix all of it yourself.</p>',
     '<h3>ملفات تقرؤها وتنقلها.</h3><p>الإعدادات بصيغة TOML، والملاحظات والأقسام بصيغة Markdown. تستطيع فتحها ونسخها وتعديلها كلها بنفسك.</p>'),
    ('<h3>Honest about the state.</h3><p>Version numbers mean what they say. What is not built yet is written down, next to what is.</p>',
     '<h3>صراحة في الحالة.</h3><p>رقم الإصدار يعني ما يقوله. وما لم يُنجَز بعد مكتوب بوضوح، إلى جانب ما أُنجز.</p>'),
    ('<h3>How I build</h3>', '<h3>طريقتي في العمل</h3>'),
]




PAGES = {"index.html": (INDEX, "/")}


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
