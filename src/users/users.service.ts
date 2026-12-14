import { BadRequestException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { PrismaService } from 'src/prisma/prisma.service';
import * as bcrypt from 'bcrypt'

export interface RemoveByEmailInterface {
  email: string;
}

export type UpdateUserData = {
  name?: string,
  email?: string,
  phone?: string
}

export type UpdatePassword = {
  currentPassword: string,
  newPassword: string,
}

@Injectable()
export class UsersService {

  constructor(private readonly prisma: PrismaService) {}

  async create(createUserDto: CreateUserDto) {
    const existingUser = await this.findUserByEmail(createUserDto.email);

    if (existingUser) {
      throw new ForbiddenException(`L'email est deja utilise`);
    }

    const hashedPassword = await bcrypt.hash(createUserDto.password, 10);

    const createdUser = await this.prisma.user.create({
      data: {
        name: createUserDto.name,
        email: createUserDto.email,
        identities: {
          create: {
            provider: 'PASSWORD',
            providerId: createUserDto.email,
            passwordHash: hashedPassword,
          }
        }
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return createdUser;
  }

  async findAll() {
    return await this.prisma.user.findMany();
  }

  async findOne(id: string) {
    return await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        isActive: true,
      }
    });
  }

  async findUserByEmail (email: string) {
    const findUser = await this.prisma.user.findUnique({
      where: { email }
    })

    return findUser;
  }

  update(id: number, updateUserDto: UpdateUserDto) {
    return `This action updates a #${id} user`;
  }

  remove(id: number) {
    return `This action removes a #${id} user`;
  }

  async validateUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        isActive: true
      }
    })

    if(!user || !user.isActive) {
      throw new BadRequestException(`Compte d'utilisateur introuvable`)
    }

    return user
  }

  async removeByEmail(data: RemoveByEmailInterface) {
    const user = await this.findUserByEmail(data.email);

    if (!user) {
      throw new NotFoundException('Utilisateur introuvable.');
    }

    await this.prisma.user.delete({
      where: {
        id: user.id,
      },
    });

    return {
      success: true,
      message: 'Utilisateur supprimé avec succès.',
    };
  }

  async updateUser(id: string, data: UpdateUserData) {
    console.log("🔍 UPDATE USER - ID:", id);
    console.log("🔍 UPDATE USER - DATA:", data);
    
    const findUser = await this.findOne(id)
    if(!findUser) {
      throw new ForbiddenException(`Utilisateur non trouve`)
    }

    try {
      const updateUser = await this.prisma.user.update({
        where: { id },
        data,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true
        }
      })
      console.log("UPDATE OK :", updateUser);
      return updateUser
    } catch (error) {
      console.log("ERREUR PRISMA :", error);
      throw error;
    }
  }

  async updatePassword(id: string, data: UpdatePassword) {
    const findUser = await this.prisma.user.findUnique({
      where: { id },
      select: {
        identities: {
          select: {
            id: true,
            passwordHash: true,
          },
        },
      },
    });

    if (!findUser) {
      throw new NotFoundException(`Utilisateur non trouvé`);
    }

    const localIdentity = findUser.identities.find((i) => i.passwordHash !== null);

    if (!localIdentity || !localIdentity.passwordHash) {
      throw new BadRequestException(`Aucun mot de passe n'est associé à ce compte`);
    }

    const isPasswordValid = await bcrypt.compare(
      data.currentPassword,
      localIdentity.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException(`L'ancien mot de passe ne correspond pas`);
    }

    const hashedNewPassword = await bcrypt.hash(data.newPassword, 10);

    await this.prisma.authIdentity.update({
      where: { id: localIdentity.id },
      data: {
        passwordHash: hashedNewPassword,
      },
    });

    return { message: 'Mot de passe mis à jour avec succès' };
  }

}
