"use client";

import { useForm, useStore } from "@tanstack/react-form";
import { useRef, useState } from "react";
import { Button } from "@/components/toy-drop/button";
import { Card } from "@/components/toy-drop/card";
import { TextAreaField, TextField } from "@/components/toy-drop/field";
import { Notice } from "@/components/toy-drop/notice";
import {
  type CreateProjectResult,
  type ProjectField,
  type ProjectInput,
  projectRules,
} from "@/lib/project-rules";
import { createProject } from "@/server/projects";

const NOT_SENT =
  "Your project was not sent. Check your connection and try again.";

const emptyProject: ProjectInput = {
  description: "",
  githubRepoUrl: "",
  name: "",
  xHandle: "",
};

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
    return { message: NOT_SENT, ok: false };
  }
}

export function SubmitProjectForm({
  onSubmitted,
}: {
  onSubmitted: (projectName: string) => void;
}) {
  const formElement = useRef<HTMLFormElement>(null);
  const [failure, setFailure] =
    useState<Extract<CreateProjectResult, { ok: false }>>();

  function focusFirstError() {
    requestAnimationFrame(() => {
      formElement.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
    });
  }

  const form = useForm({
    defaultValues: emptyProject,
    onSubmit: async ({ value }) => {
      setFailure(undefined);
      const result = await sendProject(value);

      if (result.ok) {
        onSubmitted(value.name.trim());
        return;
      }
      setFailure(result);
      if (result.fields) {
        focusFirstError();
      }
    },
    onSubmitInvalid: focusFirstError,
    validators: { onChange: projectRules },
  });

  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
  const triedToSubmit = useStore(
    form.store,
    (state) => state.submissionAttempts > 0
  );

  function renderField(
    name: ProjectField,
    render: (props: {
      error: (string | undefined)[];
      name: string;
      onBlur: () => void;
      onChange: (event: { target: { value: string } }) => void;
      value: string;
    }) => React.ReactNode
  ) {
    return (
      <form.Field name={name}>
        {({ handleBlur, handleChange, state }) =>
          render({
            // Nobody wants to be corrected halfway through a word.
            error:
              state.meta.isBlurred || triedToSubmit
                ? [
                    ...state.meta.errors.map((issue) => issue?.message),
                    failure?.fields?.[name],
                  ]
                : [],
            name,
            onBlur: handleBlur,
            onChange: (event) => {
              setFailure(undefined);
              handleChange(event.target.value);
            },
            value: state.value,
          })
        }
      </form.Field>
    );
  }

  return (
    <Card>
      <form
        aria-label="Submit your project"
        className="flex flex-col gap-6"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
        ref={formElement}
      >
        {renderField("name", (props) => (
          <TextField
            autoComplete="off"
            label="Project name"
            placeholder="open source project"
            {...props}
          />
        ))}
        {renderField("githubRepoUrl", (props) => (
          <TextField
            autoCapitalize="none"
            autoComplete="url"
            hint="Must be a public repository hosted on GitHub."
            inputMode="url"
            label="GitHub repository URL"
            placeholder="github.com/username/repo"
            spellCheck={false}
            {...props}
          />
        ))}
        {renderField("description", (props) => (
          <TextAreaField
            hint="Be descriptive: this helps during the livestream review."
            label="Project description"
            placeholder="A brief description of your project..."
            {...props}
          />
        ))}
        {renderField("xHandle", (props) => (
          <TextField
            autoCapitalize="none"
            autoComplete="off"
            hint="So we can tag you if your project is picked."
            label="X handle (optional)"
            placeholder="@username"
            spellCheck={false}
            {...props}
          />
        ))}
        {failure ? <Notice tone="error">{failure.message}</Notice> : null}
        <Button
          busy={isSubmitting}
          className="w-full sm:w-fit"
          // Leaving a field can show its error, which would push this button
          // away from under the pointer and lose the click.
          onMouseDown={(event) => event.preventDefault()}
          size="lg"
          type="submit"
        >
          {isSubmitting ? "Dropping it in…" : "Drop it in the box"}
        </Button>
      </form>
    </Card>
  );
}
