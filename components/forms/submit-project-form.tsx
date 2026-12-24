/** biome-ignore-all lint/correctness/noChildrenProp: External component */
"use client";

import { useForm, useStore } from "@tanstack/react-form";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/8bit/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/8bit/card";
import { Input } from "@/components/ui/8bit/input";
import { Textarea } from "@/components/ui/8bit/textarea";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { projectRules } from "@/lib/project-rules";
import { createProject } from "@/server/projects";
import { SubmitSuccessCard } from "../submit-success-card";

export function SubmitProjectForm() {
  const [isSubmited, setIsSubmited] = useState(false);
  const router = useRouter();

  const form = useForm({
    defaultValues: {
      description: "",
      githubRepoUrl: "",
      name: "",
      xHandle: "",
    },
    onSubmit: async ({ value }) => {
      try {
        const result = await createProject(value);
        if (!result.ok) {
          toast.error(result.message);
          return;
        }

        toast.success("Project submitted successfully. Good luck!");
        setIsSubmited(true);
        form.reset();
        router.refresh();
      } catch {
        toast.error("No answer from the server. Try again.");
      }
    },
    validators: {
      onChange: projectRules,
    },
  });

  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

  if (isSubmited) {
    return <SubmitSuccessCard />;
  }

  return (
    <Card className="mx-2">
      <CardHeader>
        <CardTitle>Submit Your Project</CardTitle>
        <CardDescription className="text-xs">
          Drop your project here
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          id="submit-project-form"
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit();
          }}
        >
          <FieldGroup>
            <form.Field
              children={(field) => {
                const isInvalid =
                  field.state.meta.isTouched === true &&
                  field.state.meta.isValid === false;

                const errorId = "form-tanstack-input-project-name-error";

                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor="form-tanstack-input-project-name">
                      Project Name
                    </FieldLabel>
                    <Input
                      aria-describedby={isInvalid ? errorId : undefined}
                      aria-invalid={isInvalid}
                      autoComplete="project-name"
                      id="form-tanstack-input-project-name"
                      name={field.name}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder="open source project"
                      value={field.state.value}
                    />
                    {isInvalid ? (
                      <FieldError
                        className="text-xs"
                        errors={field.state.meta.errors}
                        id={errorId}
                      />
                    ) : null}
                  </Field>
                );
              }}
              name="name"
            />
            <form.Field
              children={(field) => {
                const isInvalid =
                  field.state.meta.isTouched === true &&
                  field.state.meta.isValid === false;
                const descriptionId =
                  "form-tanstack-input-github-repo-url-description";
                const errorId = "form-tanstack-input-github-repo-url-error";

                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor="form-tanstack-input-github-repo-url">
                      GitHub Repository URL
                    </FieldLabel>
                    <Input
                      aria-describedby={
                        isInvalid
                          ? `${descriptionId} ${errorId}`
                          : descriptionId
                      }
                      aria-invalid={isInvalid}
                      autoComplete="url"
                      id="form-tanstack-input-github-repo-url"
                      name={field.name}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder="github.com/username/repo"
                      type="text"
                      value={field.state.value}
                    />
                    <FieldDescription className="text-xs" id={descriptionId}>
                      Must be a public repository hosted on GitHub.
                    </FieldDescription>
                    {isInvalid ? (
                      <FieldError
                        className="text-xs"
                        errors={field.state.meta.errors}
                        id={errorId}
                      />
                    ) : null}
                  </Field>
                );
              }}
              name="githubRepoUrl"
            />
            <form.Field
              children={(field) => {
                const isInvalid =
                  field.state.meta.isTouched === true &&
                  field.state.meta.isValid === false;
                const descriptionId =
                  "form-tanstack-input-project-description-description";
                const errorId = "form-tanstack-input-project-description-error";

                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor="form-tanstack-input-project-description">
                      Project Description
                    </FieldLabel>
                    <Textarea
                      aria-describedby={
                        isInvalid
                          ? `${descriptionId} ${errorId}`
                          : descriptionId
                      }
                      aria-invalid={isInvalid}
                      id="form-tanstack-input-project-description"
                      name={field.name}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder="A brief description of your project..."
                      value={field.state.value}
                    />
                    <FieldDescription className="text-xs" id={descriptionId}>
                      Be descriptive — this helps during the livestream review.
                    </FieldDescription>
                    {isInvalid ? (
                      <FieldError
                        className="text-xs"
                        errors={field.state.meta.errors}
                        id={errorId}
                      />
                    ) : null}
                  </Field>
                );
              }}
              name="description"
            />
            <form.Field
              children={(field) => {
                const isInvalid =
                  field.state.meta.isTouched === true &&
                  field.state.meta.isValid === false;
                const descriptionId =
                  "form-tanstack-input-x-handle-description";
                const errorId = "form-tanstack-input-x-handle-error";

                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor="form-tanstack-input-x-handle">
                      X Handle (optional)
                    </FieldLabel>
                    <Input
                      aria-describedby={
                        isInvalid
                          ? `${descriptionId} ${errorId}`
                          : descriptionId
                      }
                      aria-invalid={isInvalid}
                      id="form-tanstack-input-x-handle"
                      name={field.name}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder="@username"
                      value={field.state.value}
                    />
                    <FieldDescription className="text-xs" id={descriptionId}>
                      Your X/Twitter handle so we can tag you if your project is
                      picked.
                    </FieldDescription>
                    {isInvalid ? (
                      <FieldError
                        className="text-xs"
                        errors={field.state.meta.errors}
                        id={errorId}
                      />
                    ) : null}
                  </Field>
                );
              }}
              name="xHandle"
            />
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter>
        <Field className="flex gap-5" orientation="horizontal">
          <Button
            disabled={isSubmitting}
            form="submit-project-form"
            type="submit"
          >
            {isSubmitting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              "Submit"
            )}
          </Button>
        </Field>
      </CardFooter>
    </Card>
  );
}
