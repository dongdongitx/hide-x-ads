// ==UserScript==
// @name         Hide X.com Ads
// @namespace    hide-x-ads
// @version      3.4.0
// @updateURL    https://raw.githubusercontent.com/YOUR_USERNAME/hide-x-ads/main/hide-x-ads.user.js
// @downloadURL  https://raw.githubusercontent.com/YOUR_USERNAME/hide-x-ads/main/hide-x-ads.user.js
// @license      MIT
// @description  隐藏 X.com 上的推广内容（推广推文、推广话题、推荐用户等）
// @match        https://x.com/*
// @match        https://*.x.com/*
// @match        https://twitter.com/*
// @match        https://*.twitter.com/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  // ═══ 配置 ═══════════════════════════════════════════════════

  const DEBUG = false;      // true：在控制台打印被隐藏的元素
  const SCAN_DELAY_MS = 250; // 页面变化后，等待多久再扫描

  // 单独出现即代表广告的文字（必须小写）
  const AD_LABELS = new Set(['ad', 'promoted', '广告', '廣告', '推广']);

  // 带域名的广告文字
  const AD_FROM_DOMAIN_PATTERNS = [
    /^(ad|promoted)\s*from\s*\S+\.\S+/,        // Ad from xxx.com
    /^(广告|廣告)\s*(来自|來自)\s*\S+\.\S+/,   // 广告 来自 xxx.com
    /^(来自|來自)\s*\S+\.\S+\s*的(广告|廣告)/, // 来自 xxx.com 的广告
  ];

  const CELL = '[data-testid="cellInnerDiv"]';
  const CARD = 'article, [data-testid="UserCell"], [data-testid="trend"]';
  const TREND = '[data-testid="trend"]';
  const IGNORED = '[data-testid="tweetText"], [contenteditable="true"]';
  const PLACEMENT = '[data-testid="placementTracking"]';

  // ═══ 判断是否为广告 ═════════════════════════════════════════

  /**
   * 统一文字格式：去掉零宽字符和首尾空格，并转成小写。
   * @param {string} text 页面上的原始文字
   * @returns {string}
   */
  function normalize(text) {
    return text.replace(/[\u200B-\u200D\uFEFF]/g, '').trim().toLowerCase();
  }

  /**
   * 判断是否为推广趋势（"Promoted by xxx"）。
   * @param {string} text 处理过的文字
   * @param {Element} element 文字所在的元素
   * @returns {boolean}
   */
  function isPromotedTrend(text, element) {
    return text.startsWith('promoted by') && element.closest(TREND) !== null;
  }

  /**
   * 判断是否为带域名的广告标记（"Ad from xxx.com"）。
   * "Ad from" 和域名可能分在不同元素里，所以连父元素一起检查。
   * @param {string} text 处理过的文字
   * @param {Element} element 文字所在的元素
   * @returns {boolean}
   */
  function isAdFromDomain(text, element) {
    if (!/^(ad|promoted|广告|廣告|来自|來自)/.test(text)) return false;

    return [element, element.parentElement].some((candidate) => {
      const fullText = normalize(candidate?.textContent ?? '');
      // 限制长度，避免把整段内容当成广告标记
      return fullText.length <= 100
        && AD_FROM_DOMAIN_PATTERNS.some((pattern) => pattern.test(fullText));
    });
  }

  /**
   * 判断一个文本节点是否为广告标记。推文正文和输入框不检查。
   * @param {Text} node
   * @returns {boolean}
   */
  function isAdMarker(node) {
    const element = node.parentElement;
    if (element.closest(IGNORED)) return false;

    const text = normalize(node.nodeValue);
    return AD_LABELS.has(text)
      || isPromotedTrend(text, element)
      || isAdFromDomain(text, element);
  }

  // ═══ 隐藏广告 ═══════════════════════════════════════════════

  /** 用 CSS 直接隐藏 X 官方的广告占位容器。 */
  function injectStyle() {
    const style = document.createElement('style');
    style.textContent = `
      ${PLACEMENT},
      :is(${CELL}, ${CARD}, li):has(${PLACEMENT}) {
        display: none !important;
      }
    `;
    document.documentElement.appendChild(style);
  }

  /**
   * 隐藏广告标记所在的整条内容。
   * 优先隐藏整个列表项，避免留下空白。
   * @param {Element} marker 广告标记所在的元素
   */
  function hideAd(marker) {
    const target = marker.closest(CELL) || marker.closest(CARD) || marker;
    if (target.style.display === 'none') return;

    target.style.setProperty('display', 'none', 'important');
    if (DEBUG) console.log('[HideXAds] 已隐藏:', target);
  }

  /** 遍历页面上的所有文字，隐藏找到的广告。 */
  function scanPage() {
    if (!document.body) return;

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (isAdMarker(node)) hideAd(node.parentElement);
    }
  }

  // ═══ 启动 ═══════════════════════════════════════════════════

  /** 监听页面变化并重新扫描；短时间内的多次变化只扫描一次。 */
  function watchPage() {
    let scheduled = false;

    const observer = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      setTimeout(() => {
        scheduled = false;
        scanPage();
      }, SCAN_DELAY_MS);
    });

    observer.observe(document.documentElement, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }

  injectStyle();
  watchPage();
  scanPage();
  console.log('[HideXAds] v3.4.0 已启动');
})();
