import { useState, useEffect, useCallback, useRef } from 'react';
import { Search, X, Loader2, ChevronDown, Beaker } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { debounce } from 'lodash';

interface SearchSuggestion {
  id: string;
  name: string;
  cas?: string;
  smiles?: string;
  formula?: string;
  source: string;
  preview?: string; // Base64 encoded image
}

interface AutocompleteSearchProps {
  onSearch: (query: string, mode: string) => void;
  placeholder?: string;
  className?: string;
}

export function AutocompleteSearch({ onSearch, placeholder, className }: AutocompleteSearchProps) {
  const [query, setQuery] = useState('');
  const [searchMode, setSearchMode] = useState('name');
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load recent searches from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('recentChemicalSearches');
    if (saved) {
      setRecentSearches(JSON.parse(saved).slice(0, 5));
    }
  }, []);

  // Mutation for fetching autocomplete suggestions
  const fetchSuggestions = useMutation({
    mutationFn: async (searchQuery: string) => {
      if (searchQuery.length < 2) return [];
      
      return apiRequest('POST', '/api/proxy/autocomplete', {
        query: searchQuery,
        mode: searchMode,
        limit: 10,
      });
    },
    onSuccess: (data: any) => {
      setSuggestions(data.suggestions || []);
      setIsLoadingSuggestions(false);
    },
    onError: () => {
      setSuggestions([]);
      setIsLoadingSuggestions(false);
    },
  });

  // Debounced search for autocomplete
  const debouncedFetch = useCallback(
    debounce((searchQuery: string) => {
      if (searchQuery.length >= 2) {
        setIsLoadingSuggestions(true);
        fetchSuggestions.mutate(searchQuery);
      } else {
        setSuggestions([]);
      }
    }, 300),
    [searchMode]
  );

  useEffect(() => {
    debouncedFetch(query);
  }, [query, debouncedFetch]);

  const handleSearch = (searchQuery?: string) => {
    const finalQuery = searchQuery || query;
    if (finalQuery.trim()) {
      // Save to recent searches
      const updated = [finalQuery, ...recentSearches.filter(s => s !== finalQuery)].slice(0, 5);
      setRecentSearches(updated);
      localStorage.setItem('recentChemicalSearches', JSON.stringify(updated));
      
      onSearch(finalQuery, searchMode);
      setOpen(false);
    }
  };

  const handleClear = () => {
    setQuery('');
    setSuggestions([]);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSearch();
    }
    if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const searchModes = [
    { value: 'name', label: 'Name/Synonym' },
    { value: 'cas', label: 'CAS Number' },
    { value: 'smiles', label: 'SMILES' },
    { value: 'formula', label: 'Formula' },
    { value: 'inchi', label: 'InChI' },
  ];

  return (
    <div className={`relative w-full ${className}`}>
      <div className="flex gap-2">
        {/* Search Mode Selector */}
        <Popover>
          <PopoverTrigger asChild>
            <Button 
              variant="outline" 
              className="w-[140px] justify-between"
              data-testid="button-search-mode"
            >
              {searchModes.find(m => m.value === searchMode)?.label}
              <ChevronDown className="ml-2 h-4 w-4 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[140px] p-0">
            <Command>
              <CommandList>
                <CommandGroup>
                  {searchModes.map(mode => (
                    <CommandItem
                      key={mode.value}
                      onSelect={() => {
                        setSearchMode(mode.value);
                        setSuggestions([]);
                      }}
                      data-testid={`option-search-mode-${mode.value}`}
                    >
                      {mode.label}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>

        {/* Search Input with Autocomplete */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground pointer-events-none z-10" />
          <Input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (e.target.value.length >= 2) {
                setOpen(true);
              }
            }}
            onFocus={() => {
              if (query.length >= 2 || recentSearches.length > 0) {
                setOpen(true);
              }
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder || `Search 200M+ molecules by ${searchModes.find(m => m.value === searchMode)?.label}...`}
            className="pl-10 pr-10"
            data-testid="input-autocomplete-search"
          />
          {query && (
            <Button
              variant="ghost"
              size="sm"
              className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2 p-0 z-10"
              onClick={handleClear}
              data-testid="button-clear-search"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
          {isLoadingSuggestions && (
            <Loader2 className="absolute right-10 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground pointer-events-none z-10" />
          )}

          {/* Autocomplete Suggestions Dropdown */}
          {open && (query.length >= 2 || recentSearches.length > 0) && (
            <div className="absolute top-full left-0 right-0 mt-1 z-50">
              <div className="w-full rounded-md border bg-popover p-0 text-popover-foreground shadow-md outline-none">
                <Command>
                  <CommandList className="max-h-[400px]">
                    {query.length < 2 && recentSearches.length > 0 && (
                      <CommandGroup heading="Recent Searches">
                        {recentSearches.map((search, idx) => (
                          <CommandItem
                            key={idx}
                            onSelect={() => {
                              setQuery(search);
                              handleSearch(search);
                            }}
                            className="cursor-pointer"
                            data-testid={`recent-search-${idx}`}
                          >
                            <Search className="mr-2 h-4 w-4" />
                            {search}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    )}
                    
                    {isLoadingSuggestions && (
                      <CommandEmpty>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Searching databases...
                      </CommandEmpty>
                    )}
                    
                    {!isLoadingSuggestions && query.length >= 2 && suggestions.length === 0 && (
                      <CommandEmpty>No molecules found. Try a different search term.</CommandEmpty>
                    )}
                    
                    {suggestions.length > 0 && (
                      <CommandGroup heading="Suggestions">
                        {suggestions.map((suggestion) => (
                          <CommandItem
                            key={suggestion.id}
                            onSelect={() => {
                              setQuery(suggestion.name || suggestion.cas || suggestion.smiles || '');
                              handleSearch(suggestion.name || suggestion.cas || suggestion.smiles);
                            }}
                            className="cursor-pointer"
                            data-testid={`suggestion-${suggestion.id}`}
                          >
                            <div className="flex w-full items-center justify-between">
                              <div className="flex items-center gap-3">
                                {suggestion.preview ? (
                                  <img 
                                    src={suggestion.preview} 
                                    alt={suggestion.name}
                                    className="h-12 w-12 rounded border bg-white p-1"
                                  />
                                ) : (
                                  <div className="flex h-12 w-12 items-center justify-center rounded border bg-muted">
                                    <Beaker className="h-6 w-6 text-muted-foreground" />
                                  </div>
                                )}
                                <div>
                                  <div className="font-medium">{suggestion.name}</div>
                                  <div className="flex gap-2 text-sm text-muted-foreground">
                                    {suggestion.cas && <span>CAS: {suggestion.cas}</span>}
                                    {suggestion.formula && <span>{suggestion.formula}</span>}
                                  </div>
                                </div>
                              </div>
                              <Badge variant="outline" className="ml-2">
                                {suggestion.source}
                              </Badge>
                            </div>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    )}
                    
                    {query.length >= 2 && !isLoadingSuggestions && (
                      <CommandGroup>
                        <CommandItem
                          onSelect={() => handleSearch()}
                          className="cursor-pointer justify-center text-primary"
                          data-testid="search-all-databases"
                        >
                          <Search className="mr-2 h-4 w-4" />
                          Search all databases for "{query}"
                        </CommandItem>
                      </CommandGroup>
                    )}
                  </CommandList>
                </Command>
              </div>
            </div>
          )}
        </div>

        {/* Search Button */}
        <Button 
          onClick={() => handleSearch()} 
          disabled={!query.trim()}
          data-testid="button-search"
        >
          <Search className="mr-2 h-4 w-4" />
          Search
        </Button>
      </div>

      {/* Quick Search Tips */}
      <div className="mt-2 text-xs text-muted-foreground">
        <span>Tips: </span>
        <span className="italic">
          {searchMode === 'cas' && 'Enter CAS number like 50-00-0'}
          {searchMode === 'smiles' && 'Enter SMILES like CC(=O)O for acetic acid'}
          {searchMode === 'formula' && 'Enter formula like C2H4O2'}
          {searchMode === 'inchi' && 'Enter InChI or InChIKey'}
          {searchMode === 'name' && 'Enter drug name, IUPAC name, or synonym'}
        </span>
      </div>
    </div>
  );
}
