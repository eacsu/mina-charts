import { StrictMode, Suspense, useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider, TopBar, Select, Button, SearchInput } from "@eacsu/mina-ui";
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

function Gallery() {
  const [slug, setSlug] = useState(location.hash.slice(1));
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
  const shown = entries.filter((item) =>
    (item.title + item.id + item.group + item.code.split("}")[0])
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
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
        links={[
          { label: "组件", href: "#" + entries[0].id, current: entry.group !== "工作台" },
          {
            label: "工作台示例",
            href: "#" + entries.find((e) => e.group === "工作台")!.id,
            current: entry.group === "工作台",
          },
        ]}
      />
      <div className="layout">
        <aside>
          <SearchInput
            value={search}
            aria-label="查找组件"
            placeholder="查找组件"
            onChange={(e) => setSearch(e.target.value)}
          />
          <nav>
            {Array.from(new Set(shown.map((item) => item.group))).map((group) => (
              <section key={group}>
                <h2>{group}</h2>
                {shown
                  .filter((i) => i.group === group)
                  .map((i) => (
                    <a key={i.id} href={"#" + i.id} aria-current={i === entry ? "page" : undefined}>
                      {i.title}
                    </a>
                  ))}
              </section>
            ))}
            {!shown.length && <p>没有匹配的组件</p>}
          </nav>
        </aside>
        <main key={entry.id}>
          <div className="picker">
            <Select
              label="组件目录"
              value={entry.id}
              onValueChange={(id) => (location.hash = id)}
              options={entries.map((i) => ({ value: i.id, label: i.title }))}
            />
          </div>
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
