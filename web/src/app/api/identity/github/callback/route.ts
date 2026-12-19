import { currentUser, HttpError } from "@/lib/auth";
import { finishGithubLink } from "@/lib/github-oauth";

function back(req: Request, error?: string) {
  const url = new URL("/verify", req.url);
  if (error) url.searchParams.set("error", error);
  return Response.redirect(url);
}

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return Response.redirect(new URL("/login", req.url));
  try {
    await finishGithubLink(user, req);
    return back(req);
  } catch (e) {
    const message = e instanceof HttpError ? e.message : "GitHub linking failed. Please try again.";
    return back(req, message);
  }
}
