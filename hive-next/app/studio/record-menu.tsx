"use client";
import {MoreHorizontal} from 'lucide-react';
import {DropdownMenu, DropdownMenuTrigger, DropdownMenuContent} from '@/components/ui/dropdown-menu';
import type {ReactNode} from 'react';

export default function RecordMenu({label,children}:{label:string;children:ReactNode}) {
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <button type="button" aria-label={'Aktionen für '+label}><MoreHorizontal size={19}/></button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="crm-menu studio-record-menu" collisionPadding={12}>
      {children}
    </DropdownMenuContent>
  </DropdownMenu>;
}
