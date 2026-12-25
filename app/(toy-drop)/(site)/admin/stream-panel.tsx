"use client";

import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import { Badge } from "@/components/toy-drop/badge";
import { Button } from "@/components/toy-drop/button";
import { Card } from "@/components/toy-drop/card";
import { TextField } from "@/components/toy-drop/field";
import { Notice } from "@/components/toy-drop/notice";
import { Skeleton } from "@/components/toy-drop/skeleton";
import { StreamTime } from "@/components/toy-drop/stream-time";
import { toast } from "@/components/toy-drop/toaster";
import type {
  EpisodeInput,
  EpisodeResult,
  EpisodeStatus,
} from "@/lib/episode-rules";
import type { Episode } from "@/server/episode-queries";
import { saveEpisode, setEpisodeStatus } from "@/server/episodes";

const MINUTE_MS = 60_000;
const NO_ANSWER = "No answer from the server. Check the status and try again.";

const statusLabel: Record<EpisodeStatus, string> = {
  ended: "Ended",
  live: "Live now",
  planned: "Planned",
};

const statusTone = { ended: "studio", live: "live", planned: "sky" } as const;

const linkFields = [
  {
    label: "YouTube link",
    name: "youtubeUrl",
    placeholder: "https://youtube.com/live/...",
  },
  {
    label: "Twitch link",
    name: "twitchUrl",
    placeholder: "https://twitch.tv/...",
  },
  { label: "X link", name: "xUrl", placeholder: "https://x.com/..." },
] as const;

interface Draft {
  /** What a date and time input shows, in this browser's time zone. */
  startsAt: string;
  twitchUrl: string;
  xUrl: string;
  youtubeUrl: string;
}

function toDraft(episode: Episode): Draft {
  const start = episode.startsAt ? new Date(episode.startsAt) : null;
  return {
    startsAt: start
      ? new Date(start.getTime() - start.getTimezoneOffset() * MINUTE_MS)
          .toISOString()
          .slice(0, 16)
      : "",
    twitchUrl: episode.twitchUrl ?? "",
    xUrl: episode.xUrl ?? "",
    youtubeUrl: episode.youtubeUrl ?? "",
  };
}

interface Edit {
  draft: Draft;
  /** The episode as the form showed it when typing began. */
  shown: Episode;
}

const noChanges = () => () => undefined;

/** Times are in the browser's time zone, which the server does not know. */
export function StreamPanel(props: {
  episodes: Episode[];
  nextNumber: number;
}) {
  const inBrowser = useSyncExternalStore<boolean>(
    noChanges,
    () => true,
    () => false
  );

  return inBrowser ? (
    <StreamForm {...props} />
  ) : (
    <Skeleton className="h-[38rem]" />
  );
}

function StreamForm({
  episodes,
  nextNumber,
}: {
  episodes: Episode[];
  nextNumber: number;
}) {
  const live = episodes.find((item) => item.status === "live");
  const [chosen, setChosen] = useState(live?.number ?? nextNumber);
  // Null while the form shows exactly what is stored.
  const [edit, setEdit] = useState<Edit | null>(null);
  const [failure, setFailure] =
    useState<Extract<EpisodeResult, { ok: false }>>();
  const [action, setAction] = useState<EpisodeStatus | "save">();
  const [isPending, startTransition] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);

  const episode =
    episodes.find((item) => item.number === chosen) ?? episodes[0];
  const values = edit?.draft ?? toDraft(episode);
  const { number, status } = episode;
  // Asked once already, see the message.
  const isOtherNumber = failure?.archivesAs !== undefined;
  const goLive = status === "ended" ? "Go live again" : "Go live";

  function choose(next: number) {
    setChosen(next);
    setEdit(null);
    setFailure(undefined);
    heading.current?.focus();
    heading.current?.scrollIntoView({ block: "nearest" });
  }

  function run(
    name: EpisodeStatus | "save",
    message: string,
    send: () => Promise<EpisodeResult>
  ) {
    setAction(name);
    setFailure(undefined);
    startTransition(async () => {
      const result = await send().catch(
        (): EpisodeResult => ({ message: NO_ANSWER, ok: false })
      );
      startTransition(() => {
        if (result.ok) {
          setEdit(null);
          toast(
            result.keptStart
              ? `${message}. Its start time was kept, because the stream changed meanwhile.`
              : message
          );
        } else {
          setFailure(result);
        }
      });
    });
  }

  function type(change: Partial<Draft>) {
    setEdit({
      draft: { ...values, ...change },
      shown: edit?.shown ?? episode,
    });
  }

  function toInput(): EpisodeInput {
    const { startsAt, ...links } = values;
    const shown = edit?.shown ?? episode;
    const typedStart = startsAt ? new Date(startsAt).toISOString() : null;
    return {
      ...links,
      number,
      shownStatus: shown.status,
      // Only when it was edited: this tab may not know the real start yet.
      startsAt: startsAt === toDraft(shown).startsAt ? undefined : typedStart,
    };
  }

  /** Going live also saves what is typed, so a pasted link is never lost. */
  function changeStatus(next: EpisodeStatus) {
    const details = edit ? toInput() : null;
    return setEpisodeStatus(number, next, isOtherNumber, details);
  }

  const busy = (name: EpisodeStatus | "save") => isPending && action === name;
  // Only the last stream can be put back live, not one from months ago.
  const canGoLive = status === "planned" || number >= nextNumber - 1;

  return (
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <Card>
        <form
          className="flex flex-col gap-6"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!isPending) {
              run("save", `Episode ${number} saved`, () =>
                saveEpisode(toInput())
              );
            }
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              className="scroll-mt-6 text-2xl focus:outline-none"
              ref={heading}
              tabIndex={-1}
            >
              Stream: episode {number}
            </h2>
            <Badge tone={statusTone[status]}>{statusLabel[status]}</Badge>
          </div>

          {failure ? <Notice tone="error">{failure.message}</Notice> : null}

          <div className="flex flex-wrap gap-4">
            {status === "live" ? (
              <>
                <Button
                  busy={busy("ended")}
                  disabled={isPending && action !== "ended"}
                  onClick={() =>
                    run("ended", "The stream has ended", () =>
                      changeStatus("ended")
                    )
                  }
                >
                  End stream
                </Button>
                <Button
                  busy={busy("planned")}
                  disabled={isPending && action !== "planned"}
                  onClick={() =>
                    run("planned", "Back to planned", () =>
                      changeStatus("planned")
                    )
                  }
                  variant="secondary"
                >
                  Not live yet
                </Button>
              </>
            ) : null}
            {status !== "live" && canGoLive ? (
              <Button
                busy={busy("live")}
                disabled={isPending && action !== "live"}
                onClick={() =>
                  run("live", `Episode ${number} is live`, () =>
                    changeStatus("live")
                  )
                }
              >
                {isOtherNumber ? `Go live as episode ${number} anyway` : goLive}
              </Button>
            ) : null}
          </div>

          <TextField
            error={failure?.fields?.startsAt}
            hint={`In your time zone, ${Intl.DateTimeFormat().resolvedOptions().timeZone}. Visitors see theirs.`}
            label="Start"
            name="startsAt"
            onChange={(event) => type({ startsAt: event.target.value })}
            // What is typed while saving would be gone once it is saved.
            readOnly={isPending}
            type="datetime-local"
            value={values.startsAt}
          />
          {linkFields.map(({ label, name, placeholder }) => (
            <TextField
              autoCapitalize="none"
              autoComplete="off"
              error={failure?.fields?.[name]}
              inputMode="url"
              key={name}
              label={label}
              name={name}
              onChange={(event) => type({ [name]: event.target.value })}
              placeholder={placeholder}
              readOnly={isPending}
              spellCheck={false}
              value={values[name]}
            />
          ))}

          <Button
            busy={busy("save")}
            className="self-start"
            disabled={isPending && action !== "save"}
            type="submit"
            variant="secondary"
          >
            Save
          </Button>
        </form>
      </Card>

      <Card>
        <h2 className="text-2xl">All episodes</h2>
        <p className="mt-1 text-base">
          Pick one to plan it, or to add the video of an old stream.
        </p>
        <ul className="mt-4 max-h-[36rem] divide-y-2 divide-ink/15 overflow-y-auto">
          {episodes.map((item) => (
            <li
              className="flex items-center justify-between gap-4 py-3 pr-2 pl-1"
              key={item.number}
            >
              <div className="min-w-0">
                <h3 className="font-bold font-sans">Episode {item.number}</h3>
                <p className="text-base">
                  {item.status === "live" ? "Live now, " : ""}
                  {item.startsAt ? (
                    <StreamTime iso={item.startsAt} />
                  ) : (
                    "No date"
                  )}
                  {item.youtubeUrl || item.twitchUrl || item.xUrl
                    ? ""
                    : ", no link"}
                </p>
              </div>
              <Button
                aria-label={`Edit episode ${item.number}`}
                aria-pressed={item.number === number}
                className="my-1"
                disabled={isPending}
                onClick={() => choose(item.number)}
                size="sm"
                variant="secondary"
              >
                Edit
              </Button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
