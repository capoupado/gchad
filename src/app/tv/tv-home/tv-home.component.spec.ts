import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TvHomeComponent } from './tv-home.component';
import { ErrorService } from '../../error.service';
import { MemoryService } from '../../memory.service';
import { Channel } from '../../models/channel';
import { MediaType } from '../../models/mediaType';
import { ViewMode } from '../../models/viewMode';
import { Filters } from '../../models/filters';

describe('TvHomeComponent', () => {
  let component: TvHomeComponent;
  let fixture: ComponentFixture<TvHomeComponent>;

  beforeEach(async () => {
    const errorServiceStub = { handleError: () => {} };
    const memoryServiceStub = { TvSplashVisible: false };
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, ScrollingModule],
      declarations: [TvHomeComponent],
      providers: [
        { provide: ErrorService, useValue: errorServiceStub },
        { provide: MemoryService, useValue: memoryServiceStub },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(TvHomeComponent);
    component = fixture.componentInstance;
    // Do not call detectChanges — avoids ngOnInit invoke calls
  });

  // --- gridRows ---

  describe('gridRows', () => {
    it('returns empty array when rows is empty', () => {
      component.rows = [];
      expect(component.gridRows).toEqual([]);
    });

    it('chunks rows into groups of 5', () => {
      component.rows = Array.from({ length: 13 }, (_, i) =>
        ({ id: i, name: `ch${i}` } as Channel)
      );
      const result = component.gridRows;
      expect(result.length).toBe(3);
      expect(result[0].length).toBe(5);
      expect(result[1].length).toBe(5);
      expect(result[2].length).toBe(3);
    });

    it('returns one row when rows.length <= 5', () => {
      component.rows = [{ id: 1 }, { id: 2 }] as Channel[];
      expect(component.gridRows.length).toBe(1);
      expect(component.gridRows[0].length).toBe(2);
    });
  });

  // --- isItemCategory ---

  describe('isItemCategory', () => {
    it('returns true for MediaType.group', () => {
      expect(component.isItemCategory({ media_type: MediaType.group } as Channel)).toBeTrue();
    });

    it('returns true for MediaType.serie', () => {
      expect(component.isItemCategory({ media_type: MediaType.serie } as Channel)).toBeTrue();
    });

    it('returns true for MediaType.season', () => {
      expect(component.isItemCategory({ media_type: MediaType.season } as Channel)).toBeTrue();
    });

    it('returns false for MediaType.livestream', () => {
      expect(component.isItemCategory({ media_type: MediaType.livestream } as Channel)).toBeFalse();
    });

    it('returns false for MediaType.movie', () => {
      expect(component.isItemCategory({ media_type: MediaType.movie } as Channel)).toBeFalse();
    });
  });

  // --- showGridToggle ---

  describe('showGridToggle', () => {
    it('is false at root level (navStack empty)', () => {
      component.navStack = [];
      component.activeNavIndex = 0; // Live tab
      expect(component.showGridToggle).toBeFalse();
    });

    it('is true when drilled into a category on Live tab', () => {
      component.activeNavIndex = 0; // Live tab
      component.navStack = [{
        filtersSnapshot: { ...component.filters, source_ids: [], media_types: [] },
        listFocus: 0,
        label: 'Sports',
      }];
      expect(component.showGridToggle).toBeTrue();
    });

    it('is false when on favorites tab even when drilled in', () => {
      component.activeNavIndex = 3; // favorites tab index
      component.navStack = [{
        filtersSnapshot: { ...component.filters, source_ids: [], media_types: [] },
        listFocus: 0,
        label: 'Sports',
      }];
      expect(component.showGridToggle).toBeFalse();
    });
  });

  // --- breadcrumb ---

  describe('breadcrumb', () => {
    it('returns empty string at root', () => {
      component.navStack = [];
      expect(component.breadcrumb).toBe('');
    });

    it('returns single label at depth 1', () => {
      component.navStack = [{
        filtersSnapshot: { ...component.filters, source_ids: [], media_types: [] },
        listFocus: 0,
        label: 'Drama',
      }];
      expect(component.breadcrumb).toBe('Drama');
    });

    it('joins labels with › at depth 2', () => {
      const snap: Filters = { ...component.filters, source_ids: [], media_types: [] };
      component.navStack = [
        { filtersSnapshot: snap, listFocus: 0, label: 'Drama' },
        { filtersSnapshot: snap, listFocus: 3, label: 'Breaking Bad' },
      ];
      expect(component.breadcrumb).toBe('Drama › Breaking Bad');
    });
  });

  // --- toggleGrid ---

  describe('toggleGrid', () => {
    it('sets gridMode to true and resets gridFocus', () => {
      component.gridMode = false;
      component.gridFocus = 7;
      component.toggleGrid();
      expect(component.gridMode).toBeTrue();
      expect(component.gridFocus).toBe(0);
    });

    it('toggles gridMode off on second call', () => {
      component.gridMode = true;
      component.toggleGrid();
      expect(component.gridMode).toBeFalse();
    });
  });

  // --- handleGridKey ---

  describe('handleGridKey', () => {
    beforeEach(() => {
      component.rows = Array.from({ length: 12 }, (_, i) => ({ id: i } as Channel));
      component.gridMode = true;
      component.gridFocus = 0;
    });

    it('ArrowRight increments gridFocus', () => {
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      expect(component.gridFocus).toBe(1);
    });

    it('ArrowRight does not exceed last index', () => {
      component.gridFocus = 11;
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      expect(component.gridFocus).toBe(11);
    });

    it('ArrowLeft decrements gridFocus', () => {
      component.gridFocus = 3;
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
      expect(component.gridFocus).toBe(2);
    });

    it('ArrowLeft at 0 moves focus to nav', () => {
      component.gridFocus = 0;
      component.focusArea = 'list';
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
      expect(component.focusArea).toBe('nav');
    });

    it('ArrowDown moves gridFocus down by 5', () => {
      component.gridFocus = 1;
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      expect(component.gridFocus).toBe(6);
    });

    it('ArrowDown does not move past last item', () => {
      component.gridFocus = 9; // 9 + 5 = 14 > 11
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      expect(component.gridFocus).toBe(9);
    });

    it('ArrowUp moves gridFocus up by 5', () => {
      component.gridFocus = 7;
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
      expect(component.gridFocus).toBe(2);
    });

    it('ArrowUp from first row moves focus to nav', () => {
      component.gridFocus = 3; // row 0, so 3 - 5 < 0
      component.focusArea = 'list';
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
      expect(component.focusArea).toBe('nav');
    });
  });
});
