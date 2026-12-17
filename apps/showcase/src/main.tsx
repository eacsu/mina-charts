import { StrictMode, Suspense, useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ThemeProvider,
  TopBar,
  Dialog,
  IconButton,
  Button,
  SearchInput,
  type NavigationSection,
} from "@eacsu/mina-ui";
import "@eacsu/mina-ui/styles.css";
import "@eacsu/mina-charts/styles.css";
import { entries } from "./catalog";
import "./gallery.css";

const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
if (favicon) {
  const lightIcon = favicon.href;
  const darkIcon = new URL("favicon-dark.svg", lightIcon).href;
  const darkPreference = window.matchMedia("(prefers-color-scheme: dark)");
  const updateFavicon = () => {
    favicon.href = darkPreference.matches ? darkIcon : lightIcon;
  };
  updateFavicon();
  darkPreference.addEventListener("change", updateFavicon);
}

const categories = Array.from(new Set(entries.map((item) => item.section)), (label) => {
  const items = entries.filter((item) => item.section === label);
  return {
    label,
    groups: Array.from(new Set(items.map((item) => item.group)), (group) => ({
      label: group,
      items: items.filter((item) => item.group === group),
    })),
  };
});

function Gallery() {
  const [slug, setSlug] = useState(location.hash.slice(1));
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState(false);
  const entry = entries.find((item) => item.id === slug) ?? entries[0];
  useEffect(() => {
    const onHash = () => {
      setSlug(location.hash.slice(1));
      setCopied(false);
      document.querySelector(".gallery")?.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const sections: NavigationSection[] = categories.map(({ label, groups }) => ({
    id: label,
    label,
    groups: groups.map((group, index) => ({
      label: group.label,
      prominent: index === 0,
      links: group.items.map((item) => ({
        label: item.title,
        href: "#" + item.id,
        current: item === entry,
      })),
    })),
  }));
  const query = search.trim().toLowerCase();
  const shown = entries.filter((item) =>
    [item.title, item.id, item.section, item.group, item.component].some((text) =>
      text.toLowerCase().includes(query),
    ),
  );
  async function copy() {
    const code = document.querySelector("pre code")!;
    try {
      await navigator.clipboard.writeText(entry.code);
      setCopied(true);
    } catch {
      const selection = window.getSelection();
      selection?.selectAllChildren(code);
      setCopied(document.execCommand("copy"));
    }
  }
  return (
    <ThemeProvider storageKey="mina-charts:theme" className="gallery">
      <TopBar
        sticky
        brand={
          <a href="#" className="wordmark">
            <span className="mark" aria-hidden="true" />
            Mina Charts
          </a>
        }
        sections={sections}
        actions={
          <IconButton
            ref={trigger}
            label="查找组件"
            onClick={() => {
              setSearch("");
              setOpen(true);
            }}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="M15 15l6 6" />
            </svg>
          </IconButton>
        }
      />
      <Dialog title="查找组件" open={open} onOpenChange={setOpen} returnFocusTo={trigger.current}>
        <SearchInput
          className="catalog-search"
          autoFocus
          value={search}
          aria-label="查找组件"
          placeholder="搜索名称、分类或组件名"
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing && shown.length) {
              location.hash = shown[0].id;
              setOpen(false);
            }
          }}
        />
        <nav className="catalog-results" aria-label="搜索结果">
          {shown.map((item) => (
            <a key={item.id} href={"#" + item.id} onClick={() => setOpen(false)}>
              {item.title}
              <small>
                {item.section} / {item.group}
              </small>
            </a>
          ))}
          {!shown.length && <p role="status">没有匹配的组件</p>}
        </nav>
      </Dialog>
      <div className="layout">
        <main key={entry.id}>
          <h1>{entry.title}</h1>
          <p className="intro">{entry.description}</p>
          <section className="preview">
            <Suspense fallback={<p role="status">正在加载组件…</p>}>
              <entry.Demo />
            </Suspense>
          </section>
          <div className="code-title">
            <h2>使用示例</h2>
            <Button onClick={copy}>{copied ? "已复制" : "复制代码"}</Button>
          </div>
          <pre>
            <code>{entry.code}</code>
          </pre>
        </main>
      </div>
    </ThemeProvider>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Gallery />
  </StrictMode>,
);
