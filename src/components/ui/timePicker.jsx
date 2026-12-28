"use client";

import { useEffect, useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import { es } from "react-day-picker/locale";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useFireStore } from "@/store/fireStore";

export function TimePicker({ setNewDate, initial }) {
  const { theme, textTheme } = useFireStore();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(() => (initial ? new Date(initial) : new Date()));
  // Por defecto, el final del día (o la hora de la fecha inicial)
  const [time, newTime] = useState(() => {
    if (!initial) return "23:59:00";
    const d = new Date(initial);
    const p = (n) => String(n).padStart(2, "0");
    return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  });

  useEffect(() => {
    if (date) {
      const newDate = new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate(),
        time.slice(0, 2),
        time.slice(3, 5),
        time.slice(6, 8) || 0,
      );
      setNewDate(newDate);
    }
  }, [time, date]);

  return (
    <div className="flex gap-4">
      <div className="flex flex-col gap-3">
        <label htmlFor="date-picker" className="px-1">
          FECHA
        </label>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              style={{
                backgroundColor: theme,
                color: textTheme,
                border: `1px solid ${textTheme}`,
              }}
              variant="outline"
              id="date-picker"
              className="w-32 justify-between font-normal"
            >
              {date ? date.toLocaleDateString("es") : "Elegir fecha"}
              <ChevronDownIcon />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto overflow-hidden p-0" align="start">
            <Calendar
              className="bg-black!"
              mode="single"
              selected={date}
              captionLayout="dropdown"
              locale={es}
              // Con el desplegable de años, react-day-picker termina por defecto en
              // diciembre del año actual: se abre el rango a los próximos 10 años
              defaultMonth={date}
              startMonth={new Date(Math.min(Date.now(), date?.getTime() ?? Date.now()))}
              endMonth={new Date(new Date().getFullYear() + 10, 11)}
              disabled={{ before: new Date(new Date().setHours(0, 0, 0, 0)) }}
              onSelect={(date) => {
                setDate(date);
                setOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
      </div>
      <div className="flex flex-col gap-3">
        <label htmlFor="time-picker" className="px-1">
          HORA
        </label>
        <Input
          type="time"
          id="time-picker"
          step="1"
          style={{
            backgroundColor: theme,
            color: textTheme,
            border: `1px solid ${textTheme}`,
          }}
          value={time}
          onChange={(e) => newTime(e.currentTarget.value)}
          className="appearance-none [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none"
        />
      </div>
    </div>
  );
}
