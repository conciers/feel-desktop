import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CloseCircleFill, Search3Line } from "@mingcute/react";
import { SearchHistoryList, useSearchHistoryStore } from "@/features/search";
import SearchResultsList from "@/features/search/ui/SearchResultsList";
import { useTranslation } from "@/languages";
import { useUiLabel } from "@/languages/UiText";
import { cn } from "@/shared/lib";
import { useBack } from "~/app/backStack";
import { tapFeedback } from "~/native/haptics";
import { EASE } from "~/ui/Sheet";
import { SEARCH_FILTERS, useSearch, type SearchFilter } from "./useSearch";

const FILTER_LABELS: Record<SearchFilter, string> = {
  all: "common.all",
  tracks: "common.songs",
  artists: "common.artists",
  albums: "common.albums",
  playlists: "common.playlists",
};

const QUERY_LIFETIME_MS = 60_000;

export function SearchScreen({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const uiLabel = useUiLabel();
  const search = useSearch(open);
  const { query, setQuery } = search;
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const hasHistory = useSearchHistoryStore((state) => state.items.length > 0);
  const hasQuery = query.trim().length > 0;
  useBack(open, onClose);

  useEffect(() => {
    if (open) {
      const frame = requestAnimationFrame(() => input.current?.focus());
      return () => cancelAnimationFrame(frame);
    }
    input.current?.blur();
    const timer = setTimeout(() => setQuery(""), QUERY_LIFETIME_MS);
    return () => clearTimeout(timer);
  }, [open, setQuery]);

  return (
    <AnimatePresence>
      {open && (
        <motion.section
          key="search"
          aria-label={t("common.search")}
          className="feel-search absolute inset-0 z-[40] flex flex-col"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.16 } }}
          transition={{ duration: 0.22, ease: EASE }}
        >
          <motion.div
            className="shrink-0 px-[16px] pt-[calc(var(--safe-top)+12px)]"
            initial={{ y: 22, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.34, ease: EASE }}
          >
            <label className="feel-field flex h-[52px] items-center gap-[12px] rounded-[18px] px-[16px]">
              <span className="relative grid h-[20px] w-[20px] shrink-0 place-items-center text-text-tertiary">
                <AnimatePresence mode="wait" initial={false}>
                  {search.loading ? (
                    <motion.span
                      key="loading"
                      initial={{ opacity: 0, scale: 0.6 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.6 }}
                      transition={{ duration: 0.12 }}
                      className="h-[17px] w-[17px] animate-spin rounded-full border-[1.5px] border-text-secondary border-t-transparent"
                    />
                  ) : (
                    <motion.span
                      key="icon"
                      initial={{ opacity: 0, scale: 0.6 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.6 }}
                      transition={{ duration: 0.12 }}
                    >
                      <Search3Line size={20} />
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
              <input
                ref={input}
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder={t("common.search")}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  search.submit(query);
                  search.runNow();
                  input.current?.blur();
                }}
                className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[17px] text-text-primary outline-none placeholder:text-text-tertiary [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button
                  type="button"
                  aria-label={uiLabel("Clear search")}
                  onClick={() => {
                    setQuery("");
                    input.current?.focus();
                  }}
                  className="-mr-[6px] grid h-[36px] w-[36px] place-items-center border-0 bg-transparent p-0 text-text-tertiary active:scale-90"
                >
                  <CloseCircleFill size={19} />
                </button>
              )}
            </label>
          </motion.div>

          <AnimatePresence initial={false}>
            {hasQuery && (
              <motion.div
                key="filters"
                role="tablist"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.24, ease: EASE }}
                className="shrink-0 overflow-hidden"
              >
                <div className="flex gap-[6px] overflow-x-auto px-[16px] pt-[12px]">
                  {SEARCH_FILTERS.map((key) => {
                    const active = search.filter === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          tapFeedback();
                          search.setFilter(key);
                        }}
                        className={cn(
                          "relative h-[36px] shrink-0 rounded-full border-0 bg-transparent px-[15px] text-[14px] font-[550] transition-colors",
                          active ? "text-bg-primary" : "text-text-secondary",
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="search-filter"
                            className="absolute inset-0 rounded-full bg-text-primary"
                            transition={{
                              type: "spring",
                              stiffness: 420,
                              damping: 34,
                            }}
                          />
                        )}
                        <span className="relative">
                          {t(FILTER_LABELS[key])}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div
            className="feel-search-results relative mt-[10px] min-h-0 flex-1"
            onPointerDown={() => input.current?.blur()}
          >
            <AnimatePresence mode="wait">
              {search.isEmpty ? (
                <motion.div
                  key="empty"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2, ease: EASE }}
                  className="flex h-[60%] flex-col items-center justify-center gap-[6px] px-[32px] text-center"
                >
                  <p className="m-0 text-[16px] font-[550] text-text-primary">
                    {t("common.no_results")}
                  </p>
                  <p className="m-0 text-[14px] text-text-tertiary">
                    {t("common.try_another_search")}
                  </p>
                </motion.div>
              ) : hasQuery ? (
                search.rows.length > 0 && (
                  <motion.div
                    key={`rows-${search.filter}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.12 }}
                    className="h-full"
                  >
                    <SearchResultsList
                      grouped={search.filter === "all"}
                      items={search.rows}
                      isArtistSearchFilter={search.filter === "artists"}
                      isPlaylistSearchFilter={search.filter === "playlists"}
                      onPlayFromSearch={search.play}
                      onNavigateItem={search.openItem}
                      scrollRef={results}
                      partialWarning={search.partialWarning}
                    />
                  </motion.div>
                )
              ) : hasHistory ? (
                <motion.div
                  key="history"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.26, ease: EASE }}
                  className="h-full"
                >
                  <SearchHistoryList
                    onSelectQuery={(text) => {
                      setQuery(text);
                      search.submit(text);
                    }}
                    onPlayTrack={search.play}
                    onNavigateItem={search.openItem}
                    scrollRef={results}
                  />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
