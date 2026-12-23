/*
  The MIT License
  
  Copyright (c) 2017-2019 EclipseSource Munich
  https://github.com/eclipsesource/jsonforms
  
  Permission is hereby granted, free of charge, to any person obtaining a copy
  of this software and associated documentation files (the "Software"), to deal
  in the Software without restriction, including without limitation the rights
  to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
  copies of the Software, and to permit persons to whom the Software is
  furnished to do so, subject to the following conditions:
  
  The above copyright notice and this permission notice shall be included in
  all copies or substantial portions of the Software.
  
  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
  THE SOFTWARE.
*/
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { JsonFormsModule } from '@jsonforms/angular';
import {
  JsonSchema7,
  Rule,
  RuleEffect,
  UISchemaElement,
} from '@jsonforms/core';
import { angularMaterialRenderers } from '../src';

const showRule = (effect: RuleEffect): Rule => ({
  effect,
  condition: {
    scope: '#/properties/show',
    schema: { const: true },
  },
});

@Component({
  selector: 'hidden-host',
  template: `<jsonforms
    [data]="data"
    [schema]="schema"
    [uischema]="uischema"
    [renderers]="renderers"
  ></jsonforms>`,
  imports: [JsonFormsModule],
})
class HostComponent {
  data: any;
  schema: JsonSchema7;
  uischema: UISchemaElement;
  renderers = angularMaterialRenderers;
}

interface Case {
  name: string;
  schema: JsonSchema7;
  control: UISchemaElement;
  /** the element that has to be hidden */
  selector: string;
  data?: any;
}

const cases: Case[] = [
  {
    name: 'text control',
    schema: { type: 'string' },
    control: { type: 'Control', scope: '#/properties/target' } as any,
    selector: 'mat-form-field',
  },
  {
    name: 'table of primitives',
    schema: { type: 'array', items: { type: 'string' } },
    control: { type: 'Control', scope: '#/properties/target' } as any,
    selector: '.table-container',
    data: ['a'],
  },
  {
    name: 'table of objects',
    schema: {
      type: 'array',
      items: { type: 'object', properties: { foo: { type: 'string' } } },
    },
    control: {
      type: 'Control',
      scope: '#/properties/target',
      options: { showSortButtons: true },
    } as any,
    selector: '.table-container',
    data: [{ foo: 'a' }],
  },
  {
    name: 'object control',
    schema: { type: 'object', properties: { foo: { type: 'string' } } },
    control: { type: 'Control', scope: '#/properties/target' } as any,
    selector: 'mat-card',
    data: { foo: 'a' },
  },
  {
    name: 'label',
    schema: { type: 'string' },
    control: { type: 'Label', text: 'Some text' } as any,
    selector: 'label.mat-headline-6',
  },
];

describe('hidden rules', () => {
  let fixture: ComponentFixture<HostComponent>;

  const render = (c: Case, effect: RuleEffect, show: boolean) => {
    fixture = TestBed.createComponent(HostComponent);
    const host = fixture.componentInstance;
    host.schema = {
      type: 'object',
      properties: {
        show: { type: 'boolean' },
        target: c.schema,
      },
    };
    host.uischema = {
      type: 'VerticalLayout',
      elements: [
        { type: 'Control', scope: '#/properties/show' },
        { ...c.control, rule: showRule(effect) },
      ],
    } as any;
    host.data = { show, target: c.data };
    fixture.detectChanges();
  };

  const isHidden = (c: Case) => {
    // the first match is the one of the control, `show` is a boolean
    const el: HTMLElement = fixture.nativeElement.querySelector(c.selector);
    expect(el).not.toBeNull();
    return el.style.display === 'none';
  };

  const toggle = (show: boolean) => {
    const host = fixture.componentInstance;
    host.data = { ...host.data, show };
    fixture.detectChanges();
  };

  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [HostComponent, NoopAnimationsModule],
    }).compileComponents()
  );

  for (const c of cases) {
    describe(c.name, () => {
      it('is hidden at first render when SHOW is false', () => {
        render(c, RuleEffect.SHOW, false);
        expect(isHidden(c)).toBe(true);
      });
      it('is visible at first render when SHOW is true', () => {
        render(c, RuleEffect.SHOW, true);
        expect(isHidden(c)).toBe(false);
      });
      it('is hidden at first render when HIDE is true', () => {
        render(c, RuleEffect.HIDE, true);
        expect(isHidden(c)).toBe(true);
      });
      it('shows when the rule switches while mounted', () => {
        render(c, RuleEffect.SHOW, false);
        toggle(true);
        expect(isHidden(c)).toBe(false);
      });
      it('hides when the rule switches while mounted', () => {
        render(c, RuleEffect.SHOW, true);
        toggle(false);
        expect(isHidden(c)).toBe(true);
      });
    });
  }
});
