import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Calendar,
  Car,
  GraduationCap,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  AlertTriangle,
  Clock,
} from "lucide-react";

interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  type: string;
  category: "fleet" | "training" | "compliance";
  daysUntil: number;
  link: string;
}

type CategoryFilter = "all" | "fleet" | "training" | "compliance";
type UrgencyFilter = "all" | "expired" | "within7" | "within30";

const CATEGORY_CONFIG = {
  fleet: { label: "Fleet", icon: Car, colour: "blue" },
  training: { label: "Training", icon: GraduationCap, colour: "purple" },
  compliance: { label: "Compliance", icon: ShieldCheck, colour: "green" },
};

function urgencyClass(days: number): string {
  if (days < 0) return "bg-red-100 text-red-800 border-red-200";
  if (days <= 7) return "bg-red-100 text-red-800 border-red-200";
  if (days <= 30) return "bg-orange-100 text-orange-800 border-orange-200";
  if (days <= 60) return "bg-yellow-100 text-yellow-800 border-yellow-200";
  return "bg-green-100 text-green-800 border-green-200";
}

function urgencyLabel(days: number): string {
  if (days < 0) return `Expired ${Math.abs(days)}d ago`;
  if (days === 0) return "Expires today";
  if (days === 1) return "Expires tomorrow";
  return `${days}d`;
}

function categoryBadgeClass(category: string): string {
  switch (category) {
    case "fleet": return "bg-blue-100 text-blue-800";
    case "training": return "bg-purple-100 text-purple-800";
    case "compliance": return "bg-green-100 text-green-800";
    default: return "bg-muted text-foreground";
  }
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr.includes("T") ? dateStr : dateStr + "T00:00:00");
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function groupByMonth(events: CalendarEvent[]): Record<string, CalendarEvent[]> {
  const groups: Record<string, CalendarEvent[]> = {};
  for (const event of events) {
    const d = new Date(event.date.includes("T") ? event.date : event.date + "T00:00:00");
    const key = d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    if (!groups[key]) groups[key] = [];
    groups[key].push(event);
  }
  return groups;
}

// Simple month calendar view
function MonthCalendar({ events, year, month }: { events: CalendarEvent[]; year: number; month: number }) {
  const firstDay = new Date(year, month, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // Map date string -> events
  const byDay: Record<number, CalendarEvent[]> = {};
  for (const ev of events) {
    const d = new Date(ev.date.includes("T") ? ev.date : ev.date + "T00:00:00");
    if (d.getFullYear() === year && d.getMonth() === month) {
      const day = d.getDate();
      if (!byDay[day]) byDay[day] = [];
      byDay[day].push(ev);
    }
  }

  const cells: (number | null)[] = [
    ...Array(firstDay === 0 ? 6 : firstDay - 1).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const today = new Date();

  return (
    <div className="overflow-x-auto">
      <div className="grid grid-cols-7 text-center text-xs font-semibold text-muted-foreground mb-1 min-w-[420px]">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="py-1">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5 min-w-[420px]">
        {cells.map((day, i) => {
          const isToday = day !== null && today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
          const dayEvents = day ? byDay[day] ?? [] : [];
          return (
            <div
              key={i}
              className={`min-h-[60px] p-1 rounded text-xs border ${
                day ? "bg-card border-border" : "bg-transparent border-transparent"
              } ${isToday ? "ring-2 ring-primary" : ""}`}
            >
              {day && (
                <>
                  <div className={`font-medium mb-0.5 ${isToday ? "text-primary" : "text-foreground"}`}>{day}</div>
                  <div className="space-y-0.5">
                    {dayEvents.slice(0, 3).map((ev) => (
                      <div
                        key={ev.id}
                        className={`truncate px-1 rounded text-[10px] leading-4 ${urgencyClass(ev.daysUntil)}`}
                        title={ev.title}
                      >
                        {ev.title}
                      </div>
                    ))}
                    {dayEvents.length > 3 && (
                      <div className="text-muted-foreground text-[10px]">+{dayEvents.length - 3} more</div>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ComplianceCalendar() {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>("all");
  const [view, setView] = useState<"list" | "calendar">("calendar");
  const [calendarDate, setCalendarDate] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const { data: events = [], isLoading } = useQuery<CalendarEvent[]>({
    queryKey: ["/api/calendar/events"],
    staleTime: 0,
    refetchInterval: 60 * 1000,
  });

  const categoryFiltered = useMemo(() => {
    return categoryFilter === "all"
      ? events
      : events.filter((e) => e.category === categoryFilter);
  }, [events, categoryFilter]);

  const filtered = useMemo(() => {
    if (urgencyFilter === "all") return categoryFiltered;
    if (urgencyFilter === "expired") return categoryFiltered.filter((e) => e.daysUntil < 0);
    if (urgencyFilter === "within7") return categoryFiltered.filter((e) => e.daysUntil >= 0 && e.daysUntil <= 7);
    if (urgencyFilter === "within30") return categoryFiltered.filter((e) => e.daysUntil > 7 && e.daysUntil <= 30);
    return categoryFiltered;
  }, [categoryFiltered, urgencyFilter]);

  // Stats based on category-filtered events (not further urgency-filtered)
  const expired = categoryFiltered.filter((e) => e.daysUntil < 0).length;
  const within7 = categoryFiltered.filter((e) => e.daysUntil >= 0 && e.daysUntil <= 7).length;
  const within30 = categoryFiltered.filter((e) => e.daysUntil > 7 && e.daysUntil <= 30).length;

  const handleUrgencyFilter = (filter: UrgencyFilter) => {
    setUrgencyFilter(prev => prev === filter ? "all" : filter);
  };

  // Summary cards act as toggle buttons for the urgency filter.
  const urgencyCardProps = (filter: UrgencyFilter) => ({
    role: "button",
    tabIndex: 0,
    "aria-pressed": urgencyFilter === filter,
    onClick: () => handleUrgencyFilter(filter),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleUrgencyFilter(filter);
      }
    },
  });

  const monthName = new Date(calendarDate.year, calendarDate.month, 1).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });

  const grouped = useMemo(() => groupByMonth(filtered), [filtered]);

  return (
    <section className="space-y-4" aria-label="Compliance calendar">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Calendar className="h-6 w-6 text-primary" />
          <div>
            <h2 className="text-lg font-semibold">Compliance Calendar</h2>
            <p className="text-sm text-muted-foreground">MOT, training, and compliance expiry dates</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={view === "list" ? "default" : "outline"}
            size="sm"
            onClick={() => setView("list")}
          >
            List
          </Button>
          <Button
            variant={view === "calendar" ? "default" : "outline"}
            size="sm"
            onClick={() => setView("calendar")}
          >
            Month
          </Button>
        </div>
      </div>

      {/* Summary cards — click to filter by urgency */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card
          className={`border-red-200 bg-red-50 cursor-pointer transition-all hover:shadow-md ${urgencyFilter === "expired" ? "ring-2 ring-red-500" : ""}`}
          {...urgencyCardProps("expired")}
        >
          <CardContent className="p-4 flex items-center gap-3">
            <AlertTriangle className="h-6 w-6 text-red-600 shrink-0" />
            <div>
              <p className="text-2xl font-bold text-red-700">{expired}</p>
              <p className="text-xs text-red-600">Expired{urgencyFilter === "expired" ? " (filtered)" : ""}</p>
            </div>
          </CardContent>
        </Card>
        <Card
          className={`border-orange-200 bg-orange-50 cursor-pointer transition-all hover:shadow-md ${urgencyFilter === "within7" ? "ring-2 ring-orange-500" : ""}`}
          {...urgencyCardProps("within7")}
        >
          <CardContent className="p-4 flex items-center gap-3">
            <Clock className="h-6 w-6 text-orange-600 shrink-0" />
            <div>
              <p className="text-2xl font-bold text-orange-700">{within7}</p>
              <p className="text-xs text-orange-600">Within 7 days{urgencyFilter === "within7" ? " (filtered)" : ""}</p>
            </div>
          </CardContent>
        </Card>
        <Card
          className={`border-yellow-200 bg-yellow-50 cursor-pointer transition-all hover:shadow-md ${urgencyFilter === "within30" ? "ring-2 ring-yellow-500" : ""}`}
          {...urgencyCardProps("within30")}
        >
          <CardContent className="p-4 flex items-center gap-3">
            <Clock className="h-6 w-6 text-yellow-600 shrink-0" />
            <div>
              <p className="text-2xl font-bold text-yellow-700">{within30}</p>
              <p className="text-xs text-yellow-600">Within 30 days{urgencyFilter === "within30" ? " (filtered)" : ""}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Category filters */}
      <div className="flex flex-wrap gap-2">
        <Button
          variant={categoryFilter === "all" ? "default" : "outline"}
          size="sm"
          onClick={() => { setCategoryFilter("all"); setUrgencyFilter("all"); }}
        >
          All ({events.length})
        </Button>
        {(["fleet", "training", "compliance"] as const).map((cat) => {
          const { label, icon: Icon } = CATEGORY_CONFIG[cat];
          const count = events.filter((e) => e.category === cat).length;
          return (
            <Button
              key={cat}
              variant={categoryFilter === cat ? "default" : "outline"}
              size="sm"
              onClick={() => { setCategoryFilter(cat); setUrgencyFilter("all"); }}
            >
              <Icon className="h-3.5 w-3.5 mr-1.5" />
              {label} ({count})
            </Button>
          );
        })}
        {urgencyFilter !== "all" && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setUrgencyFilter("all")}
            className="text-muted-foreground"
          >
            Clear urgency filter ×
          </Button>
        )}
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            No expiry dates found for the selected filter.
          </CardContent>
        </Card>
      ) : view === "calendar" ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-lg">{monthName}</CardTitle>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                aria-label="Previous month"
                onClick={() => {
                  setCalendarDate((prev) => {
                    const d = new Date(prev.year, prev.month - 1, 1);
                    return { year: d.getFullYear(), month: d.getMonth() };
                  });
                }}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const now = new Date();
                  setCalendarDate({ year: now.getFullYear(), month: now.getMonth() });
                }}
              >
                Today
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Next month"
                onClick={() => {
                  setCalendarDate((prev) => {
                    const d = new Date(prev.year, prev.month + 1, 1);
                    return { year: d.getFullYear(), month: d.getMonth() };
                  });
                }}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <MonthCalendar events={filtered} year={calendarDate.year} month={calendarDate.month} />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([month, monthEvents]) => (
            <div key={month}>
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">{month}</h2>
              <div className="space-y-2">
                {monthEvents.map((event) => (
                  <Card key={event.id} className="hover:shadow-sm transition-shadow">
                    <CardContent className="p-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex flex-col gap-1 min-w-0">
                          <span className="font-medium text-sm truncate">{event.title}</span>
                          <span className="text-xs text-muted-foreground">{formatDate(event.date)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge className={`text-xs ${categoryBadgeClass(event.category)}`}>
                          {CATEGORY_CONFIG[event.category as keyof typeof CATEGORY_CONFIG]?.label ?? event.category}
                        </Badge>
                        <Badge className={`text-xs ${urgencyClass(event.daysUntil)}`}>
                          {urgencyLabel(event.daysUntil)}
                        </Badge>
                        <Button asChild variant="ghost" size="sm" className="h-7 w-7 p-0">
                          <Link href={event.link} aria-label={`Open ${event.title}`}>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
