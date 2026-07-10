import { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

interface ToolCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  to: string;
  color: string;
}

export const ToolCard = ({ title, description, icon: Icon, to, color }: ToolCardProps) => {
  return (
    <Link to={to} className="group block">
      <div className="relative h-full bg-card border rounded-lg p-5 transition-all duration-200 hover:shadow-md hover:border-primary/50 overflow-hidden">
        {/* Blue left accent on hover */}
        <div className="absolute left-0 top-0 bottom-0 w-[3px] bg-primary scale-y-0 group-hover:scale-y-100 transition-transform duration-200 origin-top" />

        <div
          className="w-12 h-12 rounded-lg flex items-center justify-center mb-3"
          style={{ backgroundColor: color + '12', color: color }}
        >
          <Icon className="h-6 w-6" strokeWidth={1.8} />
        </div>

        <h3 className="font-bold text-sm text-foreground mb-1.5">{title}</h3>
        <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
      </div>
    </Link>
  );
};
