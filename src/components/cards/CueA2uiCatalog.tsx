'use client';

import React from 'react';
import { createComponentImplementation } from '@a2ui/react';
import { Catalog } from '@a2ui/web_core';
import { CommonSchemas } from '@a2ui/web_core/v1_0';
import { z } from 'zod';
import { CUE_CATALOG_ID } from '@/shared/types';

const CardApi = {
  name: 'Card',
  schema: z.object({
    title: CommonSchemas.DynamicString,
    badge: CommonSchemas.DynamicString.optional(),
    spokenLine: CommonSchemas.DynamicString.optional(),
    children: CommonSchemas.ChildList,
  }),
};

const ColumnApi = {
  name: 'Column',
  schema: z.object({
    children: CommonSchemas.ChildList,
  }),
};

const RowApi = {
  name: 'Row',
  schema: z.object({
    children: CommonSchemas.ChildList,
  }),
};

const TextApi = {
  name: 'Text',
  schema: z.object({
    text: CommonSchemas.DynamicString,
  }),
};

const TextFieldApi = {
  name: 'TextField',
  schema: z.object({
    label: CommonSchemas.DynamicString,
    value: CommonSchemas.DynamicString,
  }),
};

const DateFieldApi = {
  name: 'DateField',
  schema: z.object({
    label: CommonSchemas.DynamicString,
    value: CommonSchemas.DynamicString,
    displayValue: CommonSchemas.DynamicString.optional(),
  }),
};

const ChipApi = {
  name: 'Chip',
  schema: z.object({
    label: CommonSchemas.DynamicString,
    tone: z.string().optional(),
  }),
};

const ListApi = {
  name: 'List',
  schema: z.object({
    items: z.array(z.string()),
  }),
};

const ButtonApi = {
  name: 'Button',
  schema: z.object({
    label: CommonSchemas.DynamicString,
    voiceWord: z.string().optional(),
    variant: z.string().optional(),
    action: CommonSchemas.Action,
  }),
};

function renderChild(
  child: string | { id: string; basePath?: string },
  buildChild: (id: string, basePath?: string) => React.ReactNode
) {
  return typeof child === 'string' ? buildChild(child) : buildChild(child.id, child.basePath);
}

export const CueCardComp = createComponentImplementation(CardApi, ({ props, buildChild }) => (
  <div
    data-testid="cue-a2ui-card"
    className="rounded-2xl border border-slate-200 border-t-4 border-t-blue-700 bg-white p-5 shadow-md ring-1 ring-slate-900/5"
  >
    <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
      <h3 className="font-display text-base font-extrabold text-slate-950">{props.title}</h3>
      {props.badge && (
        <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-900">
          {props.badge}
        </span>
      )}
    </div>
    <div className="space-y-3">{props.children.map((c) => renderChild(c, buildChild))}</div>
  </div>
));

export const CueColumnComp = createComponentImplementation(ColumnApi, ({ props, buildChild }) => (
  <div className="flex flex-col gap-3">{props.children.map((c) => renderChild(c, buildChild))}</div>
));

export const CueRowComp = createComponentImplementation(RowApi, ({ props, buildChild }) => (
  <div className="flex flex-wrap items-center gap-2">{props.children.map((c) => renderChild(c, buildChild))}</div>
));

export const CueTextComp = createComponentImplementation(TextApi, ({ props }) => (
  <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{props.text}</p>
));

export const CueTextFieldComp = createComponentImplementation(TextFieldApi, ({ props }) => (
  <label className="block">
    <span className="text-xs font-bold uppercase tracking-wide text-slate-600">{props.label}</span>
    <input
      type="text"
      value={props.value ?? ''}
      onChange={(e) => props.setValue(e.target.value)}
      className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-base font-semibold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
    />
  </label>
));

export const CueDateFieldComp = createComponentImplementation(DateFieldApi, ({ props }) => (
  <label className="block">
    <div className="flex items-center justify-between">
      <span className="text-xs font-bold uppercase tracking-wide text-slate-600">{props.label}</span>
      {props.displayValue && <span className="text-xs font-medium text-blue-700">{props.displayValue}</span>}
    </div>
    <input
      type="text"
      value={props.value ?? ''}
      placeholder="No due time (or ISO date)"
      onChange={(e) => props.setValue(e.target.value)}
      className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
    />
  </label>
));

export const CueChipComp = createComponentImplementation(ChipApi, ({ props }) => {
  const toneClass =
    props.tone === 'critical'
      ? 'bg-red-100 text-red-900 border-red-300'
      : props.tone === 'important'
        ? 'bg-amber-100 text-amber-900 border-amber-300'
        : props.tone === 'warning'
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-slate-100 text-slate-800 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold uppercase ${toneClass}`}>
      {props.label}
    </span>
  );
});

export const CueListComp = createComponentImplementation(ListApi, ({ props }) => (
  <ul className="space-y-1.5 text-sm text-slate-800">
    {props.items.map((item, idx) => (
      <li key={idx} className="rounded-lg bg-slate-50 px-3 py-2 font-medium">
        {item}
      </li>
    ))}
  </ul>
));

export const CueButtonComp = createComponentImplementation(ButtonApi, ({ props }) => {
  const variantClass =
    props.variant === 'primary'
      ? 'bg-blue-700 text-white hover:bg-blue-800 shadow-xs'
      : props.variant === 'danger'
        ? 'bg-red-700 text-white hover:bg-red-800 shadow-xs'
        : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50';

  return (
    <button
      type="button"
      onClick={() => props.action()}
      className={`min-h-[44px] flex-1 rounded-xl px-4 py-2 text-sm font-bold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-1 ${variantClass}`}
    >
      <span>{props.label}</span>
      {props.voiceWord && (
        <span className="ml-1.5 rounded bg-black/15 px-1.5 py-0.5 text-[11px] font-normal">
          &ldquo;{props.voiceWord}&rdquo;
        </span>
      )}
    </button>
  );
});

export const cueA2uiCatalog = new Catalog(
  CUE_CATALOG_ID,
  '1.0',
  [
    CueCardComp,
    CueColumnComp,
    CueRowComp,
    CueTextComp,
    CueTextFieldComp,
    CueDateFieldComp,
    CueChipComp,
    CueListComp,
    CueButtonComp,
  ],
  []
);
