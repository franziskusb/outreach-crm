'use client';
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_equalsString,
  filterFn_includesString,
  functionalUpdate,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnFiltersState,
  type ColumnVisibilityState,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Columns3, Search, X } from 'lucide-react';
import { useMemo } from 'react';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useLocalSetting } from '@/hooks/use-local-setting';
import { useUrlState } from '@/hooks/use-url-state';
import { ADS_CATEGORIES, adsCategory } from '@/lib/ads';
import type { Lead } from '@/lib/api';
import { STAGES } from '@/lib/domain';
import { matchesSearch } from '@/lib/filters';
import { formatDateTime, type ZoneMode } from '@/lib/time';
import type { MessageKey } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { StageBadge } from './stage-badge';

const PAGE_SIZE = 50;
const ALL = '__all';
/** Column filters kept in the URL as t_<column>=value. */
const FILTER_COLUMNS = ['stage', 'trades', 'city', 'ads'] as const;
type FilterColumn = (typeof FILTER_COLUMNS)[number];

const COLUMN_LABEL: Record<string, MessageKey> = {
  score: 'table.column.score',
  name: 'table.column.name',
  trades: 'table.column.trades',
  city: 'table.column.city',
  reviews: 'table.column.reviews',
  rating: 'table.column.rating',
  ads: 'table.column.ads',
  stage: 'table.column.stage',
  lastCallAt: 'table.column.lastCallAt',
  nextContactAt: 'table.column.nextContactAt',
};

// Module scope: v9 wants the feature set stable across renders.
const features = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  columnVisibilityFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: { equalsString: filterFn_equalsString, includesString: filterFn_includesString },
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text, basic: sortFn_basic },
});
const helper = createColumnHelper<typeof features, Lead>();

function columns(zone: ZoneMode, n: (v: number) => string) {
  const date = (v: string | null) => (v ? <span className="tabular-nums">{formatDateTime(v, zone)}</span> : <span className="text-muted-foreground">–</span>);
  return helper.columns([
    { id: 'score', accessorKey: 'score', sortUndefined: 'last', cell: (c) => <span className="tabular-nums">{c.row.original.score ?? ''}</span> },
    {
      id: 'name',
      accessorKey: 'name',
      cell: (c) => (
        <div className="max-w-72 min-w-48">
          <p className="truncate font-medium">{c.row.original.name}</p>
          {c.row.original.owner && <p className="truncate text-xs text-muted-foreground">{c.row.original.owner}</p>}
        </div>
      ),
    },
    { id: 'trades', accessorFn: (l) => l.trades ?? '', filterFn: 'equalsString', cell: (c) => <span className="block max-w-48 truncate">{c.row.original.trades}</span> },
    { id: 'city', accessorFn: (l) => l.city ?? '', filterFn: 'includesString', cell: (c) => <span className="block max-w-40 truncate">{c.row.original.city}</span> },
    { id: 'reviews', accessorKey: 'reviews', sortUndefined: 'last', cell: (c) => <span className="tabular-nums">{c.row.original.reviews ?? ''}</span> },
    { id: 'rating', accessorKey: 'rating', sortUndefined: 'last', cell: (c) => <span className="tabular-nums">{c.row.original.rating === null ? '' : n(c.row.original.rating)}</span> },
    {
      id: 'ads',
      accessorFn: (l) => l.adsStatus ?? '',
      filterFn: (row, _id, value) => adsCategory(row.original.adsStatus) === value,
      cell: (c) => <span className={cn('whitespace-nowrap', adsCategory(c.row.original.adsStatus) === 'laeuft' && 'font-medium text-primary')}>{c.row.original.adsStatus ?? ''}</span>,
    },
    {
      id: 'stage',
      accessorFn: (l) => STAGES.indexOf(l.stage),
      filterFn: (row, _id, value) => row.original.stage === value,
      cell: (c) => <StageBadge stage={c.row.original.stage} tooltip={false} />,
    },
    { id: 'lastCallAt', accessorFn: (l) => l.lastCallAt ?? '', cell: (c) => date(c.row.original.lastCallAt) },
    { id: 'nextContactAt', accessorFn: (l) => l.nextContactAt ?? '', cell: (c) => date(c.row.original.nextContactAt) },
  ]);
}

const hiddenParse = (raw: string) => raw;

export function LeadTable({ leads, zone, onOpen }: { leads: Lead[] | null; zone: ZoneMode; onOpen: (id: number) => void }) {
  const { t, n, locale } = useI18n();
  const [params, setParams] = useUrlState();
  const [hiddenRaw, setHidden] = useLocalSetting<string>('tableHidden', '', hiddenParse);
  const data = useMemo(() => (leads ?? []).filter((l) => !l.isTest), [leads]);
  // locale in the deps: dates and numbers inside the cells follow the language.
  const columnTitle = (id: string) => {
    const key = COLUMN_LABEL[id];
    return key ? t(key) : id;
  };
  const cols = useMemo(() => columns(zone, (v) => v.toLocaleString(locale)), [zone, locale]);

  const sortParam = params.get('ts');
  const sorting: SortingState = sortParam ? [{ id: sortParam.split('.')[0] ?? 'score', desc: sortParam.endsWith('.desc') }] : [];
  const columnFilters: ColumnFiltersState = FILTER_COLUMNS.flatMap((id) => {
    const value = params.get(`t_${id}`);
    return value ? [{ id, value }] : [];
  });
  const globalFilter = params.get('tq') ?? '';
  const pageIndex = Math.max(0, Number(params.get('tp') ?? '1') - 1);
  const columnVisibility: ColumnVisibilityState = Object.fromEntries(hiddenRaw.split(',').filter(Boolean).map((id) => [id, false]));

  const table = useTable({
    features,
    data,
    columns: cols,
    state: { sorting, columnFilters, globalFilter, columnVisibility, pagination: { pageIndex, pageSize: PAGE_SIZE } },
    globalFilterFn: (row, _id, value) => typeof value === 'string' && matchesSearch(row.original, value),
    onSortingChange: (u) => {
      const first = functionalUpdate(u, sorting)[0];
      setParams({ ts: first ? `${first.id}.${first.desc ? 'desc' : 'asc'}` : null, tp: null });
    },
    onPaginationChange: (u) => {
      const next = functionalUpdate(u, { pageIndex, pageSize: PAGE_SIZE });
      setParams({ tp: next.pageIndex ? String(next.pageIndex + 1) : null });
    },
    onColumnVisibilityChange: (u) => {
      const next = functionalUpdate(u, columnVisibility);
      setHidden(Object.entries(next).filter(([, v]) => !v).map(([k]) => k).join(','));
    },
    sortDescFirst: true,
    autoResetPageIndex: false,
  });

  const setFilter = (id: FilterColumn, value: string | null) => setParams({ [`t_${id}`]: value, tp: null });
  const trades = useMemo(() => [...new Set(data.map((l) => l.trades).filter((t): t is string => !!t))].sort(), [data]);
  const filtered = table.getFilteredRowModel().rows.length;
  const pageCount = Math.max(1, table.getPageCount());
  const anyFilter = columnFilters.length > 0 || globalFilter !== '';

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="lead-table">
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <div className="relative w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            defaultValue={globalFilter}
            onChange={(e) => setParams({ tq: e.target.value, tp: null })}
            placeholder={t('table.search')}
            className="h-9 pl-8"
            aria-label={t('table.searchLabel')}
          />
        </div>
        <FilterSelect label={t('table.column.stage')} value={params.get('t_stage')} onChange={(v) => setFilter('stage', v)} options={STAGES.map((s) => [s, t(`stage.${s}`)])} />
        <FilterSelect label={t('table.column.trades')} value={params.get('t_trades')} onChange={(v) => setFilter('trades', v)} options={trades.map((tr) => [tr, tr])} />
        <FilterSelect label={t('table.column.ads')} value={params.get('t_ads')} onChange={(v) => setFilter('ads', v)} options={ADS_CATEGORIES.map((a) => [a, t(`ads.${a}`)])} />
        <Input
          defaultValue={params.get('t_city') ?? ''}
          onChange={(e) => setFilter('city', e.target.value || null)}
          placeholder={t('table.city')}
          className="h-9 w-36"
          aria-label={t('table.cityLabel')}
        />
        {anyFilter && (
          <Button variant="ghost" size="sm" onClick={() => setParams({ tq: null, tp: null, ...Object.fromEntries(FILTER_COLUMNS.map((c) => [`t_${c}`, null])) })}>
            <X />
            {t('table.reset')}
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="ml-auto">
              <Columns3 />
              {t('table.columns')}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuLabel>{t('table.visibleColumns')}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {table
              .getAllLeafColumns()
              .filter((c) => c.id !== 'name')
              .map((c) => (
                <DropdownMenuCheckboxItem key={c.id} checked={c.getIsVisible()} onCheckedChange={(v) => c.toggleVisibility(v)} onSelect={(e) => e.preventDefault()}>
                  {columnTitle(c.id)}
                </DropdownMenuCheckboxItem>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-background shadow-[0_1px_0_var(--border)]">
            {table.getHeaderGroups().map((g) => (
              <TableRow key={g.id} className="hover:bg-transparent">
                {g.headers.map((h) => {
                  const sorted = h.column.getIsSorted();
                  const Icon = sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowUpDown;
                  return (
                    <TableHead key={h.id} className="h-10 px-3" aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}>
                      <button
                        onClick={h.column.getToggleSortingHandler()}
                        className={cn('-ml-1.5 inline-flex h-8 items-center gap-1 rounded px-1.5 text-xs font-medium whitespace-nowrap hover:bg-muted', sorted && 'text-foreground')}
                      >
                        {columnTitle(h.column.id)}
                        <Icon className={cn('size-3', !sorted && 'opacity-40')} />
                      </button>
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {leads === null &&
              Array.from({ length: 12 }, (_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={cols.length} className="h-12">
                    <Skeleton className="h-4 w-full" />
                  </TableCell>
                </TableRow>
              ))}
            {leads !== null && filtered === 0 && (
              <TableRow>
                <TableCell colSpan={cols.length} className="h-32 text-center text-sm text-muted-foreground">
                  {t('table.empty')}
                </TableCell>
              </TableRow>
            )}
            {table.getRowModel().rows.map((row) => (
              <TableRow key={row.id} onClick={() => onOpen(row.original.id)} className="h-12 cursor-pointer" data-lead-id={row.original.id}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id} className="px-3 py-1.5">
                    <table.FlexRender cell={cell} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="flex h-12 shrink-0 items-center justify-between border-t px-3 text-sm text-muted-foreground">
        <span className="tabular-nums" data-testid="table-count">
          {t('table.count', { shown: n(filtered), total: n(data.length) })}
        </span>
        <div className="flex items-center gap-2">
          <span className="tabular-nums">
            {t('table.page', { page: pageIndex + 1, pages: pageCount })}
          </span>
          <Button variant="outline" size="icon-sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label={t('table.prev')}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon-sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label={t('table.next')}>
            <ChevronRight />
          </Button>
        </div>
      </div>
    </div>
  );
}

function FilterSelect({ label, value, onChange, options }: { label: string; value: string | null; onChange: (v: string | null) => void; options: [string, string][] }) {
  const { t } = useI18n();
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger className={cn('h-9 w-40', value && 'border-primary text-primary')} aria-label={t('table.filterBy', { label })} size="sm">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" className="max-h-80">
        <SelectItem value={ALL}>{t('table.filterAll', { label })}</SelectItem>
        {options.map(([v, l]) => (
          <SelectItem key={v} value={v}>
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
