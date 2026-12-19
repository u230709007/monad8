"use client";
import { useData, type Project } from "@/lib/client";
import { ProjectCard } from "@/components/ProjectCard";
import { Spinner } from "@/components/ui";

export default function ProjectsPage() {
  const { data } = useData<{ projects: Project[] }>("/api/projects");
  if (!data) return <Spinner />;
  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
        <p className="mt-1 text-sm text-muted">
          You are paid for the time you spend on each task, at the project&apos;s hourly rate, up to its billable cap. On
          “Instant pay” projects, work that passes quality checks is paid within seconds.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {data.projects.map((p) => (
          <ProjectCard key={p.id} p={p} />
        ))}
      </div>
    </div>
  );
}
