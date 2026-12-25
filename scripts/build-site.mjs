import fs from "node:fs/promises";
import path from "node:path";
import { marked } from "marked";
import {
  ROOT,
  SITE_URL,
  escapeHtml,
  formatDate,
  loadArticles,
  localize,
  pairMap,
  sectorConfig
} from "./site-data.mjs";

const articles = (await loadArticles()).filter((article) => article.status === "published");
const pairs = pairMap(articles);
const byLocale = articles.reduce((groups, article) => {
  (groups[article.locale] ??= []).push(article);
  return groups;
}, {});

function bindUnits(text) {
  return String(text ?? "").replace(/(\d)\s+(GW|MW|MWh|kV)\b/g, "$1\u00A0$2");
}

function shell({ locale, title, description, canonical, alternates, assetPrefix, body, article }) {
  const language = locale === "en" ? "en" : "zh-Hant-TW";
  const image = article && article.illustrative_image !== false && sectorConfig[article.sector].image;
  const openGraph = article ? `
  <meta property="og:title" content="${escapeHtml(article.title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:type" content="article">${image ? `\n  <meta property="og:image" content="${SITE_URL}/assets/${image}">` : ""}
  <meta property="article:published_time" content="${escapeHtml(article.published_at)}">
  <meta property="article:modified_time" content="${escapeHtml(article.updated_at)}">` : "";
  return `<!doctype html>
<html lang="${language}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${canonical}">
  <link rel="alternate" hreflang="en" href="${alternates.en}">
  <link rel="alternate" hreflang="zh-TW" href="${alternates["zh-TW"]}">${article ? "" : `\n  <link rel="alternate" type="application/rss+xml" title="InfraGraph Asia RSS" href="${assetPrefix}feed.xml">`}${openGraph}
  <link rel="icon" type="image/png" href="${assetPrefix}assets/favicon.png">
  <link rel="stylesheet" href="${assetPrefix}assets/styles.css">
</head>
<body>
${body}
</body>
</html>
`;
}

function brandMark() {
  return `<span class="brand-mark" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span></span>`;
}

function header(locale, assetPrefix, route = { type: "home" }) {
  const zh = locale === "zh-TW";
  const home = route.type === "home"
    ? (zh ? "../zh-TW/" : "./")
    : `${assetPrefix}${zh ? "zh-TW/" : ""}`;
  const aboutHref = `${assetPrefix}${zh ? "zh-TW/" : ""}about/`;
  let languageLinks;
  if (route.type === "article") {
    languageLinks = `<a href="${locale === "en" ? "./" : `../../en/${route.slug}/`}"${locale === "en" ? ' aria-current="page"' : ""}>EN</a><a href="${locale === "zh-TW" ? "./" : `../../zh-TW/${route.slug}/`}"${locale === "zh-TW" ? ' aria-current="page"' : ""}>繁中</a>`;
  } else if (route.type === "about") {
    languageLinks = `<a href="${locale === "en" ? "./" : `${assetPrefix}about/`}"${locale === "en" ? ' aria-current="page"' : ""}>EN</a><a href="${locale === "zh-TW" ? "./" : `${assetPrefix}zh-TW/about/`}"${locale === "zh-TW" ? ' aria-current="page"' : ""}>繁中</a>`;
  } else {
    languageLinks = `<a href="${zh ? "../" : "./"}"${zh ? "" : ' aria-current="page"'}>EN</a><a href="${zh ? "./" : "zh-TW/"}"${zh ? ' aria-current="page"' : ""}>繁中</a>`;
  }
  const sectors = Object.values(sectorConfig);
  return `<header class="site-header"><div class="header-inner">
    <a class="brand" href="${home}" aria-label="InfraGraph Asia ${zh ? "首頁" : "home"}">${brandMark()}<span>InfraGraph Asia</span></a>
    <nav class="primary-nav" aria-label="${zh ? "網站導覽" : "Primary navigation"}">${sectors.map((item) => `<a class="nav-sector" href="${home}?sector=${item.key}#latest" data-nav-sector="${item.key}">${escapeHtml(item.labels[locale])}</a>`).join("")}<a class="nav-about" href="${aboutHref}"${route.type === "about" ? ' aria-current="page"' : ""}>${zh ? "關於" : "About"}</a></nav>
    <nav class="language-switch" aria-label="${zh ? "語言" : "Language"}">${languageLinks}</nav>
  </div></header>`;
}

function footer(locale, assetPrefix) {
  const zh = locale === "zh-TW";
  const aboutHref = `${assetPrefix}${zh ? "zh-TW/" : ""}about/`;
  const feedHref = `${assetPrefix}feed.xml`;
  return `<footer class="site-footer"><div class="footer-inner"><p class="footer-brand"><strong>InfraGraph Asia</strong><span aria-hidden="true">·</span><span>${zh ? "亞太基礎建設情報資料庫" : "APAC infrastructure intelligence database"}</span></p><p class="footer-links"><a href="${aboutHref}">${zh ? "關於與方法論" : "About &amp; Methodology"}</a><span aria-hidden="true">·</span><a href="${feedHref}">RSS</a><span aria-hidden="true">·</span><span>${zh ? "資料中心 · 電網與 HVDC · BESS · 離岸風電" : "Data Center · Grid &amp; HVDC · BESS · Offshore Wind"}</span></p></div></footer>`;
}

function renderMarkdown(content) {
  const withoutTitle = content.replace(/^\s*#\s+.*(?:\r?\n)+/, "");
  return marked
    .parse(withoutTitle)
    .replace(/<h2>(Sources?|來源)<\/h2>/, '<h2 id="sources">$1</h2>')
    .replace(/<a href="(https?:\/\/[^"]+)"/g, '<a rel="noopener noreferrer" target="_blank" href="$1"');
}

function articlePage(article) {
  const zh = article.locale === "zh-TW";
  const config = sectorConfig[article.sector];
  const country = localize(article.countries[0], "country", article.locale);
  const topic = localize(article.news_topic, "topic", article.locale);
  const date = formatDate(article.event_date, article.locale);
  const url = `${SITE_URL}/news/${article.locale}/${article.slug}/`;
  const pair = pairs.get(article.event_id);
  const alternate = (locale) => `${SITE_URL}/news/${locale}/${pair[locale].slug}/`;
  const sourceCount = article.source_urls.length;
  const heading = `<p class="eyebrow"><span class="eyebrow-sector">${escapeHtml(config.labels[article.locale])}</span><span class="eyebrow-item">${escapeHtml(topic)}</span><span class="eyebrow-item">${escapeHtml(country)}</span><time class="eyebrow-item" datetime="${article.event_date}">${escapeHtml(date)}</time></p><h1 id="article-title">${escapeHtml(bindUnits(article.title))}</h1>`;
  const articleHeading = article.illustrative_image === false
    ? `<section class="article-heading" aria-labelledby="article-title"><div class="section-inner">${heading}</div></section>`
    : `<section class="hero article-hero" style="background-image: url('../../../assets/${config.image}')" aria-labelledby="article-title"><div class="hero-content">${heading}</div><span class="image-label">${zh ? "示意圖" : "Illustrative image"}</span></section>`;
  const publishedDate = article.published_at.slice(0, 10);
  const updatedDate = article.updated_at.slice(0, 10);
  const aboutHref = `../../../${zh ? "zh-TW/" : ""}about/`;
  const byline = zh
    ? `<p class="article-byline"><a href="${aboutHref}">InfraGraph Asia 編輯團隊</a><span class="byline-item">發布於 <time datetime="${escapeHtml(publishedDate)}">${escapeHtml(formatDate(publishedDate, article.locale))}</time></span><span class="byline-item">更新於 <time datetime="${escapeHtml(updatedDate)}">${escapeHtml(formatDate(updatedDate, article.locale))}</time></span></p>`
    : `<p class="article-byline"><a href="${aboutHref}">InfraGraph Asia Editorial Team</a><span class="byline-item">Published <time datetime="${escapeHtml(publishedDate)}">${escapeHtml(formatDate(publishedDate, article.locale))}</time></span><span class="byline-item">Updated <time datetime="${escapeHtml(updatedDate)}">${escapeHtml(formatDate(updatedDate, article.locale))}</time></span></p>`;
  const body = `  <a class="skip-link" href="#article">${zh ? "前往文章" : "Skip to article"}</a>
  ${header(article.locale, "../../../", { type: "article", slug: article.slug })}
  <main>
    ${articleHeading}
    <section class="article-page" id="article"><div class="article-inner">
      <article class="article-body"><a class="back-link" href="../../../${zh ? "zh-TW/" : ""}#latest">${zh ? "← 返回最新已驗證報導" : "← Back to latest coverage"}</a>${byline}${renderMarkdown(article.content)}</article>
      <aside class="article-aside" aria-label="${zh ? "文章紀錄" : "Article record"}">
        <h2>${zh ? "已驗證紀錄" : "Verified record"}</h2>
        <dl>
          <dt>${zh ? "事件日期" : "Event date"}</dt><dd><time datetime="${article.event_date}">${escapeHtml(date)}</time></dd>
          <dt>Event ID</dt><dd class="mono-id">${escapeHtml(article.event_id)}</dd>
          <dt>Article ID</dt><dd class="mono-id">${escapeHtml(article.article_id)}</dd>
          <dt>${zh ? "產業" : "Sector"}</dt><dd>${escapeHtml(config.labels[article.locale])}</dd>
          <dt>${zh ? "主題" : "Topic"}</dt><dd>${escapeHtml(topic)}</dd>
          <dt>${zh ? "國家／市場" : "Market"}</dt><dd>${escapeHtml(country)}</dd>
          <dt>${zh ? "主要來源" : "Primary source"}</dt><dd>${escapeHtml(article.primary_source)}</dd>
          <dt>${zh ? "來源紀錄" : "Source records"}</dt><dd><a class="aside-source-link" href="#sources">${zh ? `${sourceCount} 筆公開來源 ↓` : `${sourceCount} public ${sourceCount === 1 ? "source" : "sources"} ↓`}</a></dd>
        </dl>
      </aside>
    </div></section>
  </main>
  ${footer(article.locale, "../../../")}`;
  return shell({
    locale: article.locale,
    title: `${article.title} | InfraGraph Asia`,
    description: article.summary,
    canonical: url,
    alternates: { en: alternate("en"), "zh-TW": alternate("zh-TW") },
    assetPrefix: "../../../",
    body,
    article
  });
}

function articleCard(article, prefix) {
  const zh = article.locale === "zh-TW";
  const config = sectorConfig[article.sector];
  const rawCountry = article.countries[0];
  const country = localize(rawCountry, "country", article.locale);
  const topic = localize(article.news_topic, "topic", article.locale);
  const sourceCount = article.source_urls.length;
  const sourceLabel = zh
    ? `${sourceCount} 筆來源`
    : `${sourceCount} ${sourceCount === 1 ? "source" : "sources"}`;
  return `<article class="article-card" data-sector="${config.key}" data-country="${escapeHtml(rawCountry)}">
    <div class="article-card-top">
      <div class="article-card-primary">
        <span class="sector-pill sector-pill--${config.key}">${escapeHtml(config.labels[article.locale])}</span>
        <div class="article-meta">
          <span class="topic">${escapeHtml(topic)}</span>
          <span class="meta-item">${escapeHtml(country)}</span>
          <time class="meta-item" datetime="${article.event_date}">${escapeHtml(formatDate(article.event_date, article.locale))}</time>
        </div>
      </div>
      <div class="article-evidence">
        <span class="source-pill">${escapeHtml(sourceLabel)}</span>
        <span class="card-id">${escapeHtml(article.event_id)}</span>
      </div>
    </div>
    <h3><a href="${prefix}news/${article.locale}/${article.slug}/">${escapeHtml(bindUnits(article.title))}</a></h3>
    <p>${escapeHtml(bindUnits(article.summary))}</p>
  </article>`;
}

function aboutPage(locale) {
  const zh = locale === "zh-TW";
  const prefix = zh ? "../../" : "../";
  const home = `${prefix}${zh ? "zh-TW/" : ""}`;
  const heading = zh ? "關於 InfraGraph Asia" : "About InfraGraph Asia";
  const description = zh
    ? "了解 InfraGraph Asia 的定位、公開來源查證原則、日期定義與編輯覆蓋範圍。"
    : "How InfraGraph Asia tracks Asia-Pacific infrastructure projects, verifies facts against public sources, and maintains transparent records.";
  const content = zh
    ? `<p>InfraGraph Asia 是以專案為核心的亞太基礎設施情報資料庫，追蹤融資、合約、施工里程碑與商轉等事件，並把每一個事實連回公開的來源紀錄。</p>
      <p>這不是新聞部落格。每則事件與每個專案都有穩定的識別碼、經查證的關鍵數字快照（容量、金額、日期、參與方），以及原始來源連結，讀者可以自行核對每一項主張。</p>
      <h2 id="methodology">我們如何查證</h2>
      <ul class="principles-list">
        <li><strong>只用公開來源。</strong>內容來自公司公告、政府發布、主管機關文件與可信的報導；不刊登機密資訊、未公開的投標細節或內部價格。</li>
        <li><strong>每個事實可追溯。</strong>容量、合約金額等數字都附來源；無法連回來源紀錄的數字，不會出現在站上。</li>
        <li><strong>日期有明確意義。</strong>卡片上的日期是原始公告或里程碑的日期，不是撰寫日期。專案更新時，里程碑歷史會顯示改了什麼、何時改的。</li>
        <li><strong>更正看得見。</strong>來源修正數字時，紀錄會更新並註明變更，不會默默覆蓋。</li>
      </ul>
      <h2>編輯團隊</h2>
      <p>InfraGraph Asia 由常駐台北的獨立編輯團隊維護，背景為離岸風電與基礎設施專案。本站為獨立專案，觀點與選題均為編輯團隊的意見，不代表任何雇主或客戶。</p>
      <h2>覆蓋範圍</h2>
      <p>目前覆蓋離岸風電、電網與 HVDC、儲能與資料中心，地區包括台灣、澳洲、日本、中國與東南亞。更新採事件驅動：有可查證的專案事件才新增紀錄，不按固定排程發文。</p>`
    : `<p>InfraGraph Asia is a project-first intelligence database for infrastructure across Asia-Pacific. It tracks events — financings, contracts, construction milestones, and operations — and ties every fact to a public source record.</p>
      <p>This is not a news blog. Each event and project carries a stable identifier, a verified snapshot of key figures (capacity, value, dates, parties), and links to the original sources so readers can check every claim themselves.</p>
      <h2 id="methodology">How we verify</h2>
      <ul class="principles-list">
        <li><strong>Public sources only.</strong> Coverage is built from company announcements, government releases, regulator filings, and reputable reporting. We do not publish confidential information, unpublished tender details, or internal pricing.</li>
        <li><strong>Every fact is traceable.</strong> Figures such as capacity and contract value appear with their source. If a number cannot be tied to a source record, it does not go in.</li>
        <li><strong>Dates mean something.</strong> The date on a card is the date of the underlying announcement or milestone, not the date we wrote it up. When a project is updated, the milestone history shows what changed and when.</li>
        <li><strong>Corrections are visible.</strong> If a source revises a figure, the record is updated and the change is noted, rather than silently overwritten.</li>
      </ul>
      <h2>Who runs it</h2>
      <p>InfraGraph Asia is maintained by an independent editorial team based in Taipei, with a background in offshore wind and infrastructure projects. It is an independent project: views and selections are the editors' own and do not represent any employer or client.</p>
      <h2>Coverage</h2>
      <p>Current coverage focuses on offshore wind, grid and HVDC, battery storage, and data centres across Taiwan, Australia, Japan, China, and Southeast Asia. Coverage is event-driven: new records are added when a verifiable project event occurs, not on a publishing schedule.</p>`;
  const body = `  <a class="skip-link" href="#about">${zh ? "前往內容" : "Skip to content"}</a>
  ${header(locale, prefix, { type: "about" })}
  <main>
    <section class="article-heading" aria-labelledby="about-title"><div class="section-inner">
      <p class="eyebrow">${zh ? "關於與方法論" : "About &amp; Methodology"}</p>
      <h1 id="about-title">${heading}</h1>
    </div></section>
    <section class="article-page about-page" id="about"><div class="article-inner">
      <article class="article-body about-body"><a class="back-link" href="${home}#latest">${zh ? "← 返回最新已驗證報導" : "← Back to latest coverage"}</a>${content}</article>
      <aside class="article-aside" aria-label="${zh ? "頁面資訊" : "Editorial overview"}"><h2>${zh ? "編輯原則" : "Editorial principles"}</h2><dl><dt>${zh ? "維護單位" : "Maintained by"}</dt><dd>${zh ? "InfraGraph Asia 編輯團隊" : "InfraGraph Asia Editorial Team"}</dd><dt>${zh ? "地點" : "Base"}</dt><dd>${zh ? "台北" : "Taipei"}</dd><dt>${zh ? "更新方式" : "Cadence"}</dt><dd>${zh ? "事件驅動" : "Event-driven"}</dd><dt>${zh ? "主要地區" : "Regions"}</dt><dd>${zh ? "台灣、澳洲、日本、中國與東南亞" : "Taiwan, Australia, Japan, China &amp; Southeast Asia"}</dd></dl></aside>
    </div></section>
  </main>
  ${footer(locale, prefix)}`;
  return shell({
    locale,
    title: zh ? "關於與方法論 | InfraGraph Asia" : "About & Methodology | InfraGraph Asia",
    description,
    canonical: `${SITE_URL}/${zh ? "zh-TW/" : ""}about/`,
    alternates: { en: `${SITE_URL}/about/`, "zh-TW": `${SITE_URL}/zh-TW/about/` },
    assetPrefix: prefix,
    body
  });
}

function homepage(locale) {
  const zh = locale === "zh-TW";
  const prefix = zh ? "../" : "";
  const sorted = byLocale[locale].toSorted((a, b) => b.event_date.localeCompare(a.event_date));
  const lead = sorted.find((article) => article.illustrative_image !== false);
  const isFeatured = Boolean(lead && lead !== sorted[0]);
  const config = lead && sectorConfig[lead.sector];
  const sources = new Set(sorted.flatMap((article) => article.source_urls)).size;
  const latestUpdated = sorted
    .map((article) => article.updated_at.slice(0, 10))
    .sort()
    .at(-1);
  const sectorItems = Object.entries(sectorConfig).map(([name, item]) => {
    const count = sorted.filter((article) => article.sector === name).length;
    return { ...item, name, label: item.labels[locale], count };
  });
  const countryCounts = new Map();
  for (const article of sorted) {
    const raw = article.countries[0];
    countryCounts.set(raw, (countryCounts.get(raw) ?? 0) + 1);
  }
  const countries = Array.from(countryCounts.entries())
    .map(([raw, count]) => ({ raw, label: localize(raw, "country", locale), count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, zh ? "zh-Hant" : "en"));
  const methodologyHref = `${prefix}${zh ? "zh-TW/" : ""}about/#methodology`;
  const maxSectorCount = Math.max(1, ...sectorItems.map((item) => item.count));

  const body = `  <a class="skip-link" href="#latest">${zh ? "前往最新報導" : "Skip to latest coverage"}</a>
  ${header(locale, prefix, { type: "home" })}
  <main>
    ${lead ? `<section class="hero" style="background-image: url('${prefix}assets/${config.image}')" aria-labelledby="lead-title"><div class="hero-content">
      <p class="eyebrow">${isFeatured ? `<span class="featured-badge">${zh ? "精選報導" : "Featured"}</span>` : ""}<span class="eyebrow-item">${escapeHtml(localize(lead.news_topic, "topic", locale))}</span><span class="eyebrow-item">${escapeHtml(localize(lead.countries[0], "country", locale))}</span><time class="eyebrow-item" datetime="${lead.event_date}">${escapeHtml(formatDate(lead.event_date, locale))}</time></p>
      <h1 id="lead-title">${escapeHtml(bindUnits(lead.title))}</h1>
      <p class="hero-dek">${escapeHtml(bindUnits(lead.summary))}</p>
      <a class="hero-link" href="${prefix}news/${locale}/${lead.slug}/">${zh ? "閱讀已驗證事件" : "Read verified event"} <span aria-hidden="true">→</span></a>
    </div><span class="image-label">${zh ? "示意圖" : "Illustrative image"}</span></section>` : ""}
    <section class="scope-strip" aria-label="${zh ? "資料庫摘要" : "Database provenance"}"><div class="section-inner">
      <p class="scope-summary">
        <span class="scope-label">${zh ? "已驗證情報資料庫" : "Verified intelligence"}</span>
        <span class="scope-stat">${zh ? `${sorted.length} 筆事件` : `${sorted.length} events`}</span>
        <span class="scope-stat">${zh ? `${sources} 筆公開來源` : `${sources} public sources`}</span>
        <span class="scope-stat">${zh ? `${countries.length} 個亞太市場` : `${countries.length} APAC markets`}</span>
        ${latestUpdated ? `<span class="scope-stat">${zh ? `最近更新 ${formatDate(latestUpdated, locale)}` : `Updated ${formatDate(latestUpdated, locale)}`}</span>` : ""}
      </p>
      <a class="scope-link" href="${methodologyHref}">${zh ? "查證方法 →" : "Methodology →"}</a>
    </div></section>
    <section class="news-section" id="latest"><div class="section-inner">
      <div class="section-heading">
        <div>
          <h2>${zh ? "最新已驗證報導" : "Latest verified coverage"}</h2>
          <p>${zh ? `以事件為核心的情報紀錄，每筆皆附公開來源與固定識別碼。<a class="method-inline-link" href="${methodologyHref}">查看查證方法</a>` : `Event-led intelligence records tied to public sources and stable identifiers. <a class="method-inline-link" href="${methodologyHref}">Methodology</a>`}</p>
        </div>
      </div>
      <div class="filter-panel">
        <div class="filter-bar">
          <label class="search-wrap"><span class="sr-only">${zh ? "搜尋報導" : "Search coverage"}</span><input class="search-field" type="search" data-search placeholder="${zh ? "搜尋專案、公司、國家或 Event ID" : "Search project, company or Event ID"}"></label>
          <label class="country-wrap"><span class="sr-only">${zh ? "依國家或市場篩選" : "Filter by market"}</span><select class="country-select" data-country-filter><option value="all">${zh ? `所有市場 (${countries.length})` : `All markets (${countries.length})`}</option>${countries.map((c) => `<option value="${escapeHtml(c.raw)}">${escapeHtml(c.label)} (${c.count})</option>`).join("")}</select></label>
        </div>
        <div class="filter-secondary">
          <div class="filter-buttons" role="group" aria-label="${zh ? "依產業篩選" : "Filter by sector"}">
            <button class="filter-button is-active" type="button" data-filter="all" aria-pressed="true">${zh ? "全部" : "All"} <span class="btn-count">${sorted.length}</span></button>${sectorItems.map((item) => `<button class="filter-button" type="button" data-filter="${item.key}" aria-pressed="false">${escapeHtml(item.label)} <span class="btn-count">${item.count}</span></button>`).join("")}
          </div>
          <div class="results-bar">
            <p class="results-count" data-results-count data-total="${sorted.length}" data-locale="${locale}" aria-live="polite">${zh ? `顯示 ${sorted.length} / ${sorted.length} 筆已驗證事件` : `Showing ${sorted.length} of ${sorted.length} verified events`}</p>
            <button class="reset-button" type="button" data-reset hidden>${zh ? "清除篩選" : "Reset filters"}</button>
          </div>
        </div>
      </div>
      <div class="news-grid">
        <div class="article-list">
          ${sorted.map((article) => articleCard(article, prefix)).join("\n          ")}
          <div class="empty-state" data-empty hidden>
            <p>${zh ? "沒有符合目前篩選條件的已驗證報導。" : "No verified coverage matches your current filter."}</p>
            <button class="empty-reset" type="button" data-empty-reset>${zh ? "重設所有篩選條件" : "Reset all filters"}</button>
          </div>
        </div>
        <aside class="metrics" aria-label="${zh ? "全站資料庫總覽與查證統計" : "Database totals and verification overview"}">
          <p class="metrics-caption">${zh ? "全站資料庫總覽" : "Database totals"}</p>
          <div class="metrics-kpis">
            <div class="metric"><strong>${sorted.length}</strong><span>${zh ? "筆已驗證事件" : "verified events"}</span></div>
            <div class="metric"><strong>${sources}</strong><span>${zh ? "筆公開來源" : "source records"}</span></div>
            <div class="metric"><strong>${countries.length}</strong><span>${zh ? "個亞太市場" : "APAC markets"}</span></div>
          </div>
          <div class="sector-breakdown">
            <h3>${zh ? "產業分布" : "Coverage by sector"}</h3>
            <ul class="breakdown-list">${sectorItems.map((item) => `<li><button class="breakdown-row" type="button" data-breakdown-sector="${item.key}" aria-pressed="false"><span class="breakdown-label">${escapeHtml(item.label)}</span><span class="breakdown-bar" aria-hidden="true"><span class="breakdown-fill breakdown-fill--${item.key}" style="width: ${Math.round((item.count / maxSectorCount) * 100)}%"></span></span><strong class="breakdown-value">${item.count}</strong></button></li>`).join("")}</ul>
          </div>
          <div class="method-note">
            <h3>${zh ? "證據優先" : "Evidence first"}</h3>
            <p>${zh ? "發布核准與資料庫驗證分開進行，每筆事件保留 Event ID 與原始公開來源軌跡。" : "Publication approval is separate from database validation. Every event retains its Event ID and public source trail."}</p>
            <a class="method-link" href="${methodologyHref}">${zh ? "閱讀查證方法 →" : "Read our methodology →"}</a>
          </div>
        </aside>
      </div>
    </div></section>
  </main>
  ${footer(locale, prefix)}
  <script src="${prefix}assets/app.js" defer></script>`;
  return shell({
    locale,
    title: zh ? "InfraGraph Asia｜亞洲基礎建設情報" : "InfraGraph Asia | Infrastructure intelligence",
    description: zh ? "追蹤亞洲資料中心、電網與 HVDC、BESS 及離岸風電的已驗證專案與事件。" : "Verified project and event intelligence for Asia's data centres, grids, BESS and offshore wind sectors.",
    canonical: `${SITE_URL}/${zh ? "zh-TW/" : ""}`,
    alternates: { en: `${SITE_URL}/`, "zh-TW": `${SITE_URL}/zh-TW/` },
    assetPrefix: prefix,
    body
  });
}

function feed() {
  const items = byLocale.en.toSorted((a, b) => b.event_date.localeCompare(a.event_date)).map((article) => `<item><title>${escapeHtml(article.title)}</title><link>${SITE_URL}/news/en/${article.slug}/</link><guid>${article.article_id}-en</guid><pubDate>${new Date(`${article.event_date}T00:00:00Z`).toUTCString()}</pubDate><description>${escapeHtml(article.summary)}</description></item>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>InfraGraph Asia</title><link>${SITE_URL}/</link><description>Verified Asia infrastructure project and event intelligence.</description><language>en</language>${items}</channel></rss>\n`;
}

function sitemap() {
  const home = `<url><loc>${SITE_URL}/</loc><xhtml:link rel="alternate" hreflang="en" href="${SITE_URL}/"/><xhtml:link rel="alternate" hreflang="zh-TW" href="${SITE_URL}/zh-TW/"/></url>\n  <url><loc>${SITE_URL}/zh-TW/</loc><xhtml:link rel="alternate" hreflang="en" href="${SITE_URL}/"/><xhtml:link rel="alternate" hreflang="zh-TW" href="${SITE_URL}/zh-TW/"/></url>`;
  const about = `<url><loc>${SITE_URL}/about/</loc><xhtml:link rel="alternate" hreflang="en" href="${SITE_URL}/about/"/><xhtml:link rel="alternate" hreflang="zh-TW" href="${SITE_URL}/zh-TW/about/"/></url>\n  <url><loc>${SITE_URL}/zh-TW/about/</loc><xhtml:link rel="alternate" hreflang="en" href="${SITE_URL}/about/"/><xhtml:link rel="alternate" hreflang="zh-TW" href="${SITE_URL}/zh-TW/about/"/></url>`;
  const urls = articles.toSorted((a, b) => b.event_date.localeCompare(a.event_date)).map((article) => {
    const pair = pairs.get(article.event_id);
    return `<url><loc>${SITE_URL}/news/${article.locale}/${article.slug}/</loc><lastmod>${article.updated_at.slice(0, 10)}</lastmod><xhtml:link rel="alternate" hreflang="en" href="${SITE_URL}/news/en/${pair.en.slug}/"/><xhtml:link rel="alternate" hreflang="zh-TW" href="${SITE_URL}/news/zh-TW/${pair["zh-TW"].slug}/"/></url>`;
  }).join("\n  ");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n  ${home}\n  ${about}\n  ${urls}\n</urlset>\n`;
}

await fs.rm(path.join(ROOT, "news"), { recursive: true, force: true });
for (const article of articles) {
  const destination = path.join(ROOT, "news", article.locale, article.slug);
  await fs.mkdir(destination, { recursive: true });
  await fs.writeFile(path.join(destination, "index.html"), articlePage(article));
}
await Promise.all([
  fs.mkdir(path.join(ROOT, "about"), { recursive: true }),
  fs.mkdir(path.join(ROOT, "zh-TW", "about"), { recursive: true })
]);
await Promise.all([
  fs.writeFile(path.join(ROOT, "index.html"), homepage("en")),
  fs.writeFile(path.join(ROOT, "zh-TW", "index.html"), homepage("zh-TW")),
  fs.writeFile(path.join(ROOT, "about", "index.html"), aboutPage("en")),
  fs.writeFile(path.join(ROOT, "zh-TW", "about", "index.html"), aboutPage("zh-TW")),
  fs.writeFile(path.join(ROOT, "feed.xml"), feed()),
  fs.writeFile(path.join(ROOT, "sitemap.xml"), sitemap())
]);

const siteDirectory = path.join(ROOT, "_site");
await fs.rm(siteDirectory, { recursive: true, force: true });
await fs.mkdir(siteDirectory, { recursive: true });
for (const directory of ["assets", "about", "news", "zh-TW"]) {
  await fs.cp(path.join(ROOT, directory), path.join(siteDirectory, directory), { recursive: true });
}
for (const file of ["index.html", "feed.xml", "sitemap.xml", "robots.txt"]) {
  await fs.copyFile(path.join(ROOT, file), path.join(siteDirectory, file));
}

console.log(`Built ${articles.length} article pages, 2 homepages, 2 about pages, RSS, sitemap and deployment bundle.`);
