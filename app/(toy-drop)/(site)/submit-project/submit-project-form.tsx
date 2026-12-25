"use client";

import {
  type SyntheticEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Button } from "@/components/toy-drop/button";
import { Card } from "@/components/toy-drop/card";
import { TextAreaField, TextField } from "@/components/toy-drop/field";
import { focusFirstError } from "@/components/toy-drop/focus-first-error";
import { Notice } from "@/components/toy-drop/notice";
import {
  type CreateProjectResult,
  type ProjectField,
  type ProjectInput,
  projectRules,
} from "@/lib/project-rules";
import { createProject } from "@/server/projects";

/** Without an answer nobody knows if it was saved. The server keeps it once. */
const NO_ANSWER =
  "No answer came back, so your project may not have arrived. Check your connection and try again. It cannot go in twice.";

type FieldErrors = Partial<Record<ProjectField, string>>;

/** Expected problems come back as a result; a lost connection throws. */
async function sendProject(
  project: ProjectInput
): Promise<CreateProjectResult> {
  try {
    const result: unknown = await createProject(project);

    if (typeof result === "string") {
      return { message: result, ok: false };
    }
    if (result && typeof result === "object" && "ok" in result) {
      return result as CreateProjectResult;
    }
    return { ok: true };
  } catch {
    return { message: NO_ANSWER, ok: false };
  }
}

function readProject(form: HTMLFormElement): ProjectInput {
  const data = new FormData(form);
  const text = (name: ProjectField) => String(data.get(name) ?? "");

  return {
    description: text("description"),
    githubRepoUrl: text("githubRepoUrl"),
    name: text("name"),
    xHandle: text("xHandle"),
  };
}

function findErrors(project: ProjectInput): FieldErrors {
  const errors: FieldErrors = {};

  for (const issue of projectRules.safeParse(project).error?.issues ?? []) {
    errors[issue.path[0] as ProjectField] ??= issue.message;
  }
  return errors;
}

const subscribeToNothing = () => () => undefined;

/** False until the scripts have loaded, which can take a while on a phone. */
function useReady() {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
}

/**
 * The browser keeps the text, not React: whatever someone typed before the
 * scripts loaded still counts.
 */
export function SubmitProjectForm({
  onSubmitted,
}: {
  onSubmitted: (projectName: string) => void;
}) {
  const formElement = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const ready = useReady();

  function showErrors(fieldErrors: FieldErrors) {
    setErrors(fieldErrors);
    requestAnimationFrame(() => focusFirstError(formElement.current));
  }

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }

    const project = readProject(event.currentTarget);
    const fieldErrors = findErrors(project);
    setMessage(undefined);

    if (Object.keys(fieldErrors).length > 0) {
      showErrors(fieldErrors);
      return;
    }

    setErrors({});
    setBusy(true);
    const result = await sendProject(project);
    setBusy(false);

    if (result.ok) {
      onSubmitted(project.name.trim());
      return;
    }
    setMessage(result.message);
    if (result.fields) {
      showErrors(result.fields);
    }
  }

  function fieldProps(name: ProjectField) {
    function check() {
      if (formElement.current) {
        const { [name]: error } = findErrors(readProject(formElement.current));
        setErrors((current) => ({ ...current, [name]: error }));
      }
    }

    return {
      error: errors[name],
      name,
      onBlur: check,
      onChange: () => {
        setMessage(undefined);
        // Nobody wants to be corrected halfway through a word, so typing only
        // updates an error that is already there.
        if (errors[name]) {
          check();
        }
      },
    };
  }

  return (
    <Card>
      <form
        aria-label="Submit your project"
        className="flex flex-col gap-6 *:scroll-my-6"
        noValidate
        onSubmit={handleSubmit}
        ref={formElement}
      >
        <TextField
          autoComplete="off"
          label="Project name"
          placeholder="open source project"
          {...fieldProps("name")}
        />
        <TextField
          autoCapitalize="none"
          autoComplete="url"
          hint="Must be a public repository hosted on GitHub."
          inputMode="url"
          label="GitHub repository URL"
          placeholder="github.com/username/repo"
          spellCheck={false}
          {...fieldProps("githubRepoUrl")}
        />
        <TextAreaField
          hint="Be descriptive: this helps during the livestream review."
          label="Project description"
          placeholder="A brief description of your project..."
          {...fieldProps("description")}
        />
        <TextField
          autoCapitalize="none"
          autoComplete="off"
          hint="So we can tag you if your project is picked."
          label="X handle (optional)"
          placeholder="@username"
          spellCheck={false}
          {...fieldProps("xHandle")}
        />
        {message ? <Notice tone="error">{message}</Notice> : null}
        <Button
          busy={busy}
          className="w-full sm:w-fit"
          // Without scripts, a press would reload the page and lose the text.
          disabled={!ready}
          // Leaving a field can show its error, which would push this button
          // away from under the pointer and lose the click.
          onMouseDown={(event) => event.preventDefault()}
          size="lg"
          type="submit"
        >
          {busy ? "Dropping it in…" : "Drop it in the box"}
        </Button>
      </form>
    </Card>
  );
}
