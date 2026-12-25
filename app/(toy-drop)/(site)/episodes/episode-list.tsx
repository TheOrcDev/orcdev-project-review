"use client";

import Link from "next/link";
import { useQueryState } from "nuqs";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/toy-drop/button";
import { Notice } from "@/components/toy-drop/notice";
import { EpisodeCard } from "./episode-card";
import { searchParser } from "./episode-search";
import { countOf, type Episode, searchEpisodes } from "./episodes";
import { withReplay } from "./replays";

const INITIAL_VISIBLE_EPISODES = 6;
const EPISODE_HASH_RE = /^#episode-\d+$/;

export function EpisodeList({ episodes }: { episodes: Episode[] }) {
  const [search, setSearch] = useQueryState("search", searchParser);
  const [showAll, setShowAll] = useState(false);

  // Links like /episodes#episode-3, for example from the shelf on the front
  // page, also work for episodes that are not shown yet.
  useEffect(() => {
    const target = window.location.hash;
    if (!EPISODE_HASH_RE.test(target)) {
      return;
    }
    if (!showAll) {
      setShowAll(true);
      return;
    }
    document
      .querySelector(target)
      ?.closest("article")
      ?.scrollIntoView({ block: "start" });
  }, [showAll]);

  const searching = search.trim() !== "";
  const found = searchEpisodes(episodes, search);
  const visible =
    showAll || searching ? found : found.slice(0, INITIAL_VISIBLE_EPISODES);

  if (episodes.length === 0) {
    return (
      <Notice className="mt-8 max-w-xl" title="The shelf is still empty.">
        <p>Reviewed projects show up here after the first stream.</p>
      </Notice>
    );
  }

  function openAll() {
    const next = episodes[INITIAL_VISIBLE_EPISODES];
    flushSync(() => setShowAll(true));
    // The button is gone now, so keyboard users continue at the first new box.
    document
      .querySelector<HTMLElement>(`#episode-${next.number}`)
      ?.focus({ preventScroll: true });
  }

  function clearSearch() {
    setSearch(null);
    // The button goes away with the search, so focus moves to the search box.
    document.querySelector<HTMLElement>("input[type=search]")?.focus();
  }

  return (
    <>
      <p className="mt-3 text-xl" role="status">
        {searching ? describe(found, "found") : describe(episodes, "reviewed")}
      </p>

      {found.length > 0 ? (
        <div className="mt-6 grid gap-6 items-start md:grid-cols-2 lg:grid-cols-3">
          {visible.map((episode) => (
            <EpisodeCard
              key={episode.number}
              searching={searching}
              {...withReplay(episode)}
            />
          ))}
        </div>
      ) : (
        <Notice
          className="mt-8 max-w-xl items-start"
          title={`Nothing here called “${search.trim()}”.`}
        >
          <p className="[overflow-wrap:anywhere]">
            Try a shorter word or your GitHub name. Not picked yet? Your project
            can still go in the box.
          </p>
          <div className="mt-3 mb-1 flex flex-wrap gap-4">
            <Button onClick={clearSearch} variant="secondary">
              Clear search
            </Button>
            <Button asChild>
              <Link href="/submit-project">Submit your project</Link>
            </Button>
          </div>
        </Notice>
      )}

      {visible.length < found.length ? (
        <div className="mt-10 flex justify-center">
          <Button onClick={openAll} variant="secondary">
            Show all {found.length} episodes
          </Button>
        </div>
      ) : null}
    </>
  );
}

function describe(episodes: Episode[], what: string): string {
  const projects = episodes.reduce((sum, { projects: p }) => sum + p.length, 0);
  if (projects === 0) {
    return `No projects ${what}`;
  }
  return `${countOf(projects, "project")} ${what} in ${countOf(episodes.length, "episode")}`;
}
