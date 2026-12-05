import { Globe } from "lucide-react";
import { GithubIcon, LinkedinIcon } from "@/components/shared/brand-icons";
import { site } from "@/config/site";

/** The author's profiles and the repository: shown in the About section and the home footer. */
export const authorLinks = [
  { href: site.author.linkedin, label: "LinkedIn", Icon: LinkedinIcon },
  { href: site.repository, label: "GitHub", Icon: GithubIcon },
  { href: site.author.portfolio, label: "jmmg.dev", Icon: Globe },
];
