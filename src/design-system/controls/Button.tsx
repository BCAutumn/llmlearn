import type { ComponentPropsWithoutRef } from 'react';
import './Button.css';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet';

export interface ButtonProps extends ComponentPropsWithoutRef<'button'> {
  variant?: ButtonVariant | undefined;
}

/** 按钮只有三种：主要（实心）、次要（描边）、安静（纯文字）。一屏之内最多一个主要按钮。 */
export function Button({
  variant = 'secondary',
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  const classes = ['ds-button', `ds-button--${variant}`, className].filter(Boolean).join(' ');
  return <button type={type} className={classes} {...rest} />;
}

export interface ButtonLinkProps extends ComponentPropsWithoutRef<'a'> {
  variant?: ButtonVariant | undefined;
}

/** 外观是按钮、行为是链接（跳转页面时用它，不要用按钮加 onClick 跳转）。 */
export function ButtonLink({ variant = 'secondary', className, ...rest }: ButtonLinkProps) {
  const classes = ['ds-button', `ds-button--${variant}`, className].filter(Boolean).join(' ');
  return <a className={classes} {...rest} />;
}
