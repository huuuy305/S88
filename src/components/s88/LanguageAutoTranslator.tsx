import React, { useContext, useEffect } from 'react';
import LanguageContext from '../../contexts/languageContext';
import { translateViToEn } from '../../i18n/viToEnDict';

const SKIP_TAGS = new Set([
	'SCRIPT',
	'STYLE',
	'NOSCRIPT',
	'CODE',
	'PRE',
	'TEXTAREA',
	'INPUT',
	'SVG',
	'PATH',
	'CANVAS',
]);

const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'] as const;

// Store exact original Vietnamese text & last translated English string per node/element
const textOriginalMap = new WeakMap<Text, string>();
const textLastEnMap = new WeakMap<Text, string>();
const attrOriginalMap = new WeakMap<Element, Record<string, string>>();
const attrLastEnMap = new WeakMap<Element, Record<string, string>>();
let originalDocTitle = '';
let lastEnDocTitle = '';

function shouldSkipElement(el: Element | null): boolean {
	let curr: Element | null = el;
	while (curr) {
		if (SKIP_TAGS.has(curr.tagName)) return true;
		if (curr.getAttribute('data-no-translate') === 'true') return true;
		curr = curr.parentElement;
	}
	return false;
}

function processTextNode(node: Text, lang: 'vi' | 'en') {
	if (!node.parentElement || shouldSkipElement(node.parentElement)) return;
	const current = node.nodeValue || '';
	if (!current.trim()) return;

	if (lang === 'en') {
		const prevEn = textLastEnMap.get(node);
		if (prevEn !== undefined && current === prevEn) {
			return; // Already translated
		}
		// Fresh or updated Vietnamese content -> save original and translate
		textOriginalMap.set(node, current);
		const translated = translateViToEn(current);
		if (translated !== current) {
			textLastEnMap.set(node, translated);
			node.nodeValue = translated;
		} else {
			textLastEnMap.set(node, current);
		}
	} else {
		const orig = textOriginalMap.get(node);
		if (orig !== undefined && current !== orig) {
			node.nodeValue = orig;
		}
		textLastEnMap.delete(node);
	}
}

function processElementAttrs(el: Element, lang: 'vi' | 'en') {
	if (el.getAttribute('data-no-translate') === 'true') return;
	if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'SVG') return;

	for (let i = 0; i < TRANSLATABLE_ATTRS.length; i += 1) {
		const attr = TRANSLATABLE_ATTRS[i];
		const val = el.getAttribute(attr);
		if (!val) continue;

		if (lang === 'en') {
			let lastMap = attrLastEnMap.get(el);
			if (lastMap && lastMap[attr] === val) continue;
			let origMap = attrOriginalMap.get(el);
			if (!origMap) {
				origMap = {};
				attrOriginalMap.set(el, origMap);
			}
			origMap[attr] = val;
			const translated = translateViToEn(val);
			if (!lastMap) {
				lastMap = {};
				attrLastEnMap.set(el, lastMap);
			}
			lastMap[attr] = translated;
			if (translated !== val) {
				el.setAttribute(attr, translated);
			}
		} else {
			const origMap = attrOriginalMap.get(el);
			if (origMap && origMap[attr] !== undefined && val !== origMap[attr]) {
				el.setAttribute(attr, origMap[attr]);
			}
			const lastMap = attrLastEnMap.get(el);
			if (lastMap) delete lastMap[attr];
		}
	}
}

function walkAndApply(root: Node, lang: 'vi' | 'en') {
	if (root.nodeType === Node.TEXT_NODE) {
		processTextNode(root as Text, lang);
		return;
	}
	if (root.nodeType === Node.ELEMENT_NODE) {
		const el = root as Element;
		if (el.getAttribute('data-no-translate') === 'true') return;
		processElementAttrs(el, lang);
	}

	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
	let current: Node | null = walker.nextNode();
	while (current) {
		if (current.nodeType === Node.TEXT_NODE) {
			processTextNode(current as Text, lang);
		} else if (current.nodeType === Node.ELEMENT_NODE) {
			processElementAttrs(current as Element, lang);
		}
		current = walker.nextNode();
	}
}

const LanguageAutoTranslator: React.FC = () => {
	const { language } = useContext(LanguageContext);

	useEffect(() => {
		let isApplying = false;
		let rafId: number | null = null;
		const pendingRoots = new Set<Node>();

		const syncDocumentTitle = () => {
			if (language === 'en') {
				if (document.title && document.title !== lastEnDocTitle) {
					originalDocTitle = document.title;
					const tr = translateViToEn(originalDocTitle);
					lastEnDocTitle = tr;
					if (tr !== document.title) document.title = tr;
				}
			} else if (originalDocTitle && document.title === lastEnDocTitle) {
				document.title = originalDocTitle;
				lastEnDocTitle = '';
			}
		};

		const applyFull = () => {
			isApplying = true;
			try {
				walkAndApply(document.body, language);
				syncDocumentTitle();
			} finally {
				isApplying = false;
			}
		};

		applyFull();

		if (language !== 'en') {
			return undefined;
		}

		const flushPending = () => {
			rafId = null;
			if (pendingRoots.size === 0) return;
			isApplying = true;
			try {
				pendingRoots.forEach((node) => {
					if (document.body.contains(node)) {
						walkAndApply(node, 'en');
					}
				});
				pendingRoots.clear();
				syncDocumentTitle();
			} finally {
				isApplying = false;
			}
		};

		const observer = new MutationObserver((mutations) => {
			if (isApplying) return;
			for (let i = 0; i < mutations.length; i += 1) {
				const m = mutations[i];
				if (m.type === 'childList') {
					m.addedNodes.forEach((n) => pendingRoots.add(n));
				} else if (m.type === 'characterData' && m.target) {
					pendingRoots.add(m.target);
				} else if (m.type === 'attributes' && m.target) {
					pendingRoots.add(m.target);
				}
			}
			if (pendingRoots.size > 0 && rafId === null) {
				rafId = window.requestAnimationFrame(flushPending);
			}
		});

		observer.observe(document.body, {
			childList: true,
			subtree: true,
			characterData: true,
			attributes: true,
			attributeFilter: ['placeholder', 'title', 'aria-label'],
		});

		const titleEl = document.querySelector('title');
		let titleObserver: MutationObserver | null = null;
		if (titleEl) {
			titleObserver = new MutationObserver(() => {
				if (!isApplying) syncDocumentTitle();
			});
			titleObserver.observe(titleEl, { childList: true, characterData: true, subtree: true });
		}

		return () => {
			observer.disconnect();
			if (titleObserver) titleObserver.disconnect();
			if (rafId !== null) window.cancelAnimationFrame(rafId);
		};
	}, [language]);

	return null;
};

export default LanguageAutoTranslator;
