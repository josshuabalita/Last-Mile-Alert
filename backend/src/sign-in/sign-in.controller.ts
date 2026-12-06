import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpException,
  Logger,
  NotFoundException,
  Post,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { EmailChannel } from '../delivery/channels/email.channel';
import { FakeSmsChannel } from '../delivery/channels/fake-sms.channel';
import { contactKey } from '../users/user';
import { parseContact } from '../users/user-input';
import { UserStore } from '../users/user-store';
import { SignInCodes } from './sign-in-codes';

/** Signing in with a code instead of a password. */
@Controller('sign-in')
export class SignInController {
  private readonly logger = new Logger(SignInController.name);

  constructor(
    private readonly users: UserStore,
    private readonly codes: SignInCodes,
    private readonly email: EmailChannel,
    private readonly sms: FakeSmsChannel,
  ) {}

  @Post('code')
  @HttpCode(204)
  async sendCode(@Body() body: unknown): Promise<void> {
    const { email, phone } = readContact(body);
    const user = await this.users.findByContact({ email, phone });
    if (!user) {
      throw new NotFoundException('No account uses that email or phone number');
    }
    if (email && !this.email.isReady()) {
      throw new ServiceUnavailableException('Email is not set up');
    }
    const key = contactKey(email, phone);
    const code = this.codes.create(key);
    if (!code) {
      throw new HttpException('Wait a minute before asking again', 429);
    }
    const text = `Your Last Mile Alert sign-in code is ${code}. It works for 10 minutes.`;
    try {
      if (email) {
        await this.email.sendText(user.email!, 'Your sign-in code', text);
      } else {
        await this.sms.sendText(user.phone!, text);
      }
    } catch (error) {
      this.codes.forget(key);
      this.logger.warn(`Code not sent: ${String(error)}`);
      throw new ServiceUnavailableException('The code could not be sent');
    }
  }

  @Post()
  @HttpCode(200)
  async signIn(
    @Body() body: unknown,
  ): Promise<{ id: string; email?: string; phone?: string }> {
    const { email, phone } = readContact(body);
    const { code } = body as { code?: unknown };
    const user = await this.users.findByContact({ email, phone });
    if (
      !user ||
      typeof code !== 'string' ||
      !this.codes.use(contactKey(email, phone), code.trim())
    ) {
      throw new UnauthorizedException('That code is wrong or has expired');
    }
    return { id: user.id, email: user.email, phone: user.phone };
  }
}

/** Exactly one of email or phone. */
function readContact(body: unknown) {
  const { email, phone } = parseContact(body);
  if (!email === !phone) {
    throw new BadRequestException('Provide an email or a phone number');
  }
  return { email, phone };
}
