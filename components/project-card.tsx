import Link from "next/link";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/8bit/card";
import type { PickedProject } from "@/db/schema";
import { Button } from "./ui/8bit/button";

export function ProjectCard({ project }: { project: PickedProject }) {
  const url = project.githubRepoUrl.startsWith("https://")
    ? project.githubRepoUrl
    : `https://${project.githubRepoUrl}`;

  return (
    <Card className="w-full max-w-96">
      <CardHeader>
        <CardTitle>{project.name}</CardTitle>
        <CardDescription>{project.description}</CardDescription>

        <CardContent className="mt-5 flex justify-center">
          <Button asChild>
            <Link href={url} rel="noopener noreferrer" target="_blank">
              View Project
            </Link>
          </Button>
        </CardContent>
      </CardHeader>
    </Card>
  );
}
